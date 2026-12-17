package ch.admin.bar.siardsuite.localwebapp.preview;

import ch.admin.bar.siardsuite.localwebapp.database.DbmsConnectionData;
import ch.admin.bar.siardsuite.localwebapp.support.EventStreamClient;
import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import ch.enterag.utils.background.Progress;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec "Start a database preview", "Preview progress and outcome stream" and "Cancel and close a
 * preview" through the REST API, with a fake loader that reports 40 % and waits until released.
 */
@QuarkusTest
class DatabasePreviewsResourceTest {

    private static final Duration WAIT = Duration.ofSeconds(10);
    private static final Map<String, String> REQUEST = Map.of("dbmsId", "postgresql", "host", "localhost",
            "port", "5432", "dbName", "shop", "user", "admin", "password", "s3cret-Pa55");

    @Inject
    DatabasePreviews previews;

    @Inject
    ArchiveRegistry registry;

    @TempDir
    Path dir;

    private final ObjectMapper json = new ObjectMapper();
    private final List<Path> files = new ArrayList<>();
    private final List<AtomicBoolean> closed = new ArrayList<>();
    private final List<String> started = new ArrayList<>();
    private volatile CountDownLatch release = new CountDownLatch(1);
    private String cookie;

    @BeforeEach
    void fakeLoader() {
        cookie = Sessions.cookieValue();
        QuarkusMock.installMockForType(new JdbcPreviewLoader() {
            @Override
            public Loaded load(DbmsConnectionData database, Progress progress, Consumer<Connection> connected)
                    throws Exception {
                AtomicBoolean isClosed = new AtomicBoolean();
                Path file = dir.resolve("preview-" + files.size() + ".siard");
                files.add(file);
                closed.add(isClosed);
                Connection connection = PreviewFixtures.connection(isClosed);
                connected.accept(connection);
                progress.notifyProgress(40);
                while (!release.await(10, TimeUnit.MILLISECONDS)) {
                    if (progress.cancelRequested()) {
                        throw new SQLException("connection closed");
                    }
                }
                // a released loader of a cancelled preview must not write into the temporary folder
                if (progress.cancelRequested()) {
                    throw new SQLException("connection closed");
                }
                PreviewFixtures.writeStructure(file);
                return new Loaded(file, connection);
            }
        }, JdbcPreviewLoader.class);
    }

    @AfterEach
    void closeAll() {
        // cancel first: a released loader that is still loading writes a file the folder's deletion races with
        started.forEach(previews::delete);
        release.countDown();
        registry.closeAll();
    }

    @Test
    void previewStarts() {
        io.restassured.response.Response response = Sessions.authenticated().contentType(ContentType.JSON).body(REQUEST)
                .post("/api/database-previews")
                .then().statusCode(202).contentType(ContentType.JSON)
                .body("previewId", matchesPattern("[A-Za-z0-9_-]{22,}"))
                .body(not(containsString("s3cret-Pa55")))
                .extract().response();
        started.add(response.path("previewId"));
    }

    @Test
    void malformedRequest() {
        Sessions.authenticated().contentType(ContentType.JSON).body(Map.of("dbmsId", "postgresql", "host", "localhost",
                        "port", "70000", "dbName", "shop", "user", "admin"))
                .post("/api/database-previews")
                .then().statusCode(400).contentType("application/problem+json");
        assertTrue(files.isEmpty());
    }

    @Test
    void progressUntilReady() throws Exception {
        String id = start();
        try (EventStreamClient stream = open(id)) {
            assertEquals(200, stream.status());
            assertEquals("loading", nextState(stream).get("state").asText());
            release.countDown();
            JsonNode ready = nextStateAfterLoading(stream);
            assertEquals("ready", ready.get("state").asText());
            assertTrue(ready.get("archiveId").asText().length() >= 22);
            assertTrue(awaitEnd(stream), "stream did not end");
        }
    }

    @Test
    void lateSubscriberGetsTheFinalState() throws Exception {
        String id = start();
        release.countDown();
        String archiveId = awaitReady(id);
        try (EventStreamClient stream = open(id)) {
            JsonNode first = nextState(stream);
            assertEquals("ready", first.get("state").asText());
            assertEquals(archiveId, first.get("archiveId").asText());
            assertTrue(awaitEnd(stream), "stream did not end");
        }
    }

    @Test
    void closingTheStreamKeepsLoading() throws Exception {
        String id = start();
        try (EventStreamClient stream = open(id)) {
            assertEquals("loading", nextState(stream).get("state").asText());
        }
        try (EventStreamClient stream = open(id)) {
            JsonNode first = nextState(stream);
            assertEquals("loading", first.get("state").asText());
            assertEquals(40, first.get("percent").asInt());
        }
    }

    @Test
    void unknownPreview() {
        Sessions.authenticated().header("Accept", "text/event-stream")
                .get("/api/database-previews/AAAAAAAAAAAAAAAAAAAAAA/events")
                .then().statusCode(404).contentType("application/problem+json");
    }

    @Test
    void cancelWhileLoading() throws Exception {
        String id = start();
        try (EventStreamClient stream = open(id)) {
            assertEquals("loading", nextState(stream).get("state").asText());
            Sessions.authenticated().delete("/api/database-previews/" + id).then().statusCode(204);
            assertEquals("cancelled", nextStateAfterLoading(stream).get("state").asText());
            assertTrue(awaitEnd(stream), "stream did not end");
        }
        assertTrue(closed.get(0).get());
    }

    @Test
    void closeAReadyPreview() throws Exception {
        String id = start();
        release.countDown();
        String archiveId = awaitReady(id);

        Sessions.authenticated().delete("/api/database-previews/" + id).then().statusCode(204);

        Sessions.authenticated().get("/api/archives/" + archiveId).then().statusCode(404);
        assertFalse(Files.exists(files.get(0)));
        assertTrue(closed.get(0).get());
    }

    @Test
    void deleteTwice() {
        String id = start();
        Sessions.authenticated().delete("/api/database-previews/" + id).then().statusCode(204);
        Sessions.authenticated().delete("/api/database-previews/" + id)
                .then().statusCode(404).contentType("application/problem+json");
    }

    @Test
    void newPreviewReplacesTheEarlierOne() throws Exception {
        String first = start();
        release.countDown();
        String archiveId = awaitReady(first);

        // the latch is already open, so the second job writes its file; wait for it, or it can
        // still hold the file open while the temporary folder is deleted (Windows refuses)
        awaitReady(start());

        Sessions.authenticated().get("/api/archives/" + archiveId).then().statusCode(404);
        assertTrue(closed.get(0).get());
    }

    @Test
    void startRequiresASession() {
        given().contentType(ContentType.JSON).body(REQUEST).post("/api/database-previews")
                .then().statusCode(401).contentType("application/problem+json");
        given().cookie(Sessions.cookieName(), "not-the-secret").contentType(ContentType.JSON).body(REQUEST)
                .post("/api/database-previews")
                .then().statusCode(401).contentType("application/problem+json");
        assertTrue(files.isEmpty(), "database contacted");
    }

    @Test
    void streamRequiresASession() {
        String id = start();
        given().header("Accept", "text/event-stream").get("/api/database-previews/" + id + "/events")
                .then().statusCode(401).contentType("application/problem+json")
                .body(not(containsString("loading")));
        given().cookie(Sessions.cookieName(), "not-the-secret").header("Accept", "text/event-stream")
                .get("/api/database-previews/" + id + "/events")
                .then().statusCode(401).contentType("application/problem+json");
    }

    @Test
    void deleteRequiresASession() throws Exception {
        String id = start();
        release.countDown();
        String archiveId = awaitReady(id);

        given().delete("/api/database-previews/" + id).then().statusCode(401);
        given().cookie(Sessions.cookieName(), "not-the-secret").delete("/api/database-previews/" + id)
                .then().statusCode(401);

        assertTrue(previews.find(id).isPresent());
        Sessions.authenticated().get("/api/archives/" + archiveId).then().statusCode(200);
    }

    @Test
    void previewArchiveRequiresASession() throws Exception {
        String id = start();
        release.countDown();
        String archiveId = awaitReady(id);

        given().get("/api/archives/" + archiveId)
                .then().statusCode(401).body(not(containsString("customer")));
        given().cookie(Sessions.cookieName(), "not-the-secret").get("/api/archives/" + archiveId)
                .then().statusCode(401).body(not(containsString("customer")));
    }

    private String start() {
        String id = Sessions.authenticated().contentType(ContentType.JSON).body(REQUEST)
                .post("/api/database-previews")
                .then().statusCode(202)
                .extract().path("previewId");
        started.add(id);
        return id;
    }

    private String awaitReady(String id) throws Exception {
        PreviewState state = PreviewFixtures.awaitFinal(previews.find(id).orElseThrow());
        return ((PreviewState.Ready) state).archiveId();
    }

    private EventStreamClient open(String id) throws Exception {
        return EventStreamClient.open(Sessions.port(), "/api/database-previews/" + id + "/events",
                Sessions.cookieName(), cookie);
    }

    private JsonNode nextState(EventStreamClient stream) throws Exception {
        assertTrue(stream.awaitLine(line -> line.replace(" ", "").equals("event:state"), WAIT).isPresent(), "no state event");
        Optional<String> data = stream.awaitLine(line -> line.startsWith("data:"), WAIT);
        assertTrue(data.isPresent(), "no data line");
        return json.readTree(data.get().substring("data:".length()).trim());
    }

    private JsonNode nextStateAfterLoading(EventStreamClient stream) throws Exception {
        JsonNode state = nextState(stream);
        int percent = 0;
        while ("loading".equals(state.get("state").asText())) {
            assertTrue(state.get("percent").asInt() >= percent, "percent decreased");
            percent = state.get("percent").asInt();
            state = nextState(stream);
        }
        return state;
    }

    private static boolean awaitEnd(EventStreamClient stream) throws InterruptedException {
        stream.awaitLine(line -> false, WAIT);
        return stream.ended();
    }
}
