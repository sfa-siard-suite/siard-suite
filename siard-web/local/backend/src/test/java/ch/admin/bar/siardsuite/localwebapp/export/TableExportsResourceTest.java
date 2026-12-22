package ch.admin.bar.siardsuite.localwebapp.export;

import static ch.admin.bar.siardsuite.localwebapp.export.ExportFixtures.WAIT;
import static ch.admin.bar.siardsuite.localwebapp.export.ExportFixtures.awaitEnd;
import static ch.admin.bar.siardsuite.localwebapp.export.ExportFixtures.copy;
import static ch.admin.bar.siardsuite.localwebapp.export.ExportFixtures.names;
import static ch.admin.bar.siardsuite.localwebapp.export.ExportFixtures.open;
import static ch.admin.bar.siardsuite.localwebapp.export.ExportFixtures.path;
import static ch.admin.bar.siardsuite.localwebapp.export.ExportFixtures.request;
import static ch.admin.bar.siardsuite.localwebapp.export.ExportFixtures.start;
import static ch.admin.bar.siardsuite.localwebapp.export.ExportFixtures.tsimple;
import static ch.admin.bar.siardsuite.localwebapp.support.Sessions.authenticated;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.notNullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import jakarta.inject.Inject;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import ch.admin.bar.siardsuite.localwebapp.support.EventStreamClient;
import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import io.quarkus.test.junit.QuarkusTest;

/** Spec local-web-table-export: starting, progress, cancelling and shutdown of an export (design D8–D10). */
@QuarkusTest
class TableExportsResourceTest {

    @Inject
    ArchiveRegistry registry;

    @Inject
    TableExports exports;

    @Inject
    ObjectMapper json;

    @TempDir
    Path dir;

    private Path target;
    private ExportFixtures.RowHold hold;

    @BeforeEach
    void setUp() throws IOException {
        target = Files.createDirectory(dir.resolve("target"));
        hold = null;
    }

    @AfterEach
    void tearDown() throws InterruptedException {
        if (hold != null) {
            hold.release();
        }
        exports.afterRow(() -> {
        });
        for (Export export : exports.all()) {
            export.awaitEnd(WAIT.toMillis());
        }
        registry.closeAll();
    }

    // --- Starting an export

    @Test
    void startsAnExport() throws Exception {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));

        String exportId = start(archiveId, target).then().statusCode(202).body("exportId", notNullValue())
                .extract().path("exportId");

        assertInstanceOf(ExportState.Done.class, awaitEnd(exports.find(archiveId, exportId).orElseThrow()));
        assertTrue(Files.exists(target.resolve("SampleSchema/TSIMPLE.html")));
    }

    @Test
    void invalidRequest() throws IOException {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));
        List<Map<String, Object>> bodies = List.of(
                request("csv", target.toString(), tsimple()),
                request("html", target.toString(), List.of()),
                request("html", target.toString(), List.of(Map.of("schema", "SampleSchema", "table", "NOPE"))),
                request("html", "relative/path", tsimple()),
                request("html", dir.resolve("missing").toString(), tsimple()));

        for (Map<String, Object> body : bodies) {
            authenticated().contentType("application/json").body(body).post(path(archiveId))
                    .then().statusCode(400);
        }
        assertEquals(List.of(), names(target));
    }

    @Test
    void fileAlreadyExists() throws IOException {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));
        Files.createDirectory(target.resolve("SampleSchema"));
        Files.writeString(target.resolve("SampleSchema/TSIMPLE.html"), "old");

        start(archiveId, target).then().statusCode(409)
                .body("type", equalTo(TableExports.TARGET_EXISTS))
                .body("detail", equalTo(Path.of("SampleSchema", "TSIMPLE.html").toString()));

        assertEquals("old", Files.readString(target.resolve("SampleSchema/TSIMPLE.html")));
    }

    @Test
    void secondExportOfTheSameArchive() throws Exception {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));
        holdExports();
        start(archiveId, target).then().statusCode(202);
        hold.awaitHeld();

        start(archiveId, Files.createDirectory(dir.resolve("other"))).then().statusCode(409)
                .body("type", equalTo(TableExports.RUNNING));
    }

    @Test
    void startWithoutSession() throws IOException {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));

        given().contentType("application/json").body(request("html", target.toString(), tsimple()))
                .post(path(archiveId)).then().statusCode(401);

        assertEquals(List.of(), names(target));
    }

    // --- Export progress

    @Test
    void progressRisesToDone() throws Exception {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));
        holdExports();
        String exportId = start(archiveId, target).then().statusCode(202).extract().path("exportId");
        hold.awaitHeld();

        try (EventStreamClient stream = events(archiveId, exportId)) {
            hold.release();
            JsonNode state = nextState(stream);
            int percent = 0;
            while ("running".equals(state.get("state").asText())) {
                assertTrue(state.get("percent").asInt() >= percent, "percent decreased");
                percent = state.get("percent").asInt();
                state = nextState(stream);
            }
            assertEquals("done", state.get("state").asText());
            assertEquals(target.toString(), state.get("folder").asText());
        }
    }

    @Test
    void failedExport() throws Exception {
        String archiveId = open(ExportFixtures.evilSample(dir));
        String exportId = start(archiveId, target).then().statusCode(202).extract().path("exportId");

        ExportState state = awaitEnd(exports.find(archiveId, exportId).orElseThrow());

        ExportState.Failed failed = assertInstanceOf(ExportState.Failed.class, state);
        assertTrue(failed.message().contains("content/schema0/table0/../../../../evil.bin"), failed.message());
        assertEquals(List.of(), names(target));
        assertFalse(Files.exists(dir.resolve("evil.bin")));
    }

    @Test
    void subscribingAfterTheEnd() throws Exception {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));
        String exportId = start(archiveId, target).then().statusCode(202).extract().path("exportId");
        awaitEnd(exports.find(archiveId, exportId).orElseThrow());

        try (EventStreamClient stream = events(archiveId, exportId)) {
            assertEquals("done", nextState(stream).get("state").asText());
            assertTrue(stream.awaitLine(line -> false, WAIT).isEmpty());
            assertTrue(stream.ended(), "the stream did not end after the final state");
        }
    }

    @Test
    void unknownExportOrNoSession() throws Exception {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));
        String exportId = start(archiveId, target).then().statusCode(202).extract().path("exportId");
        awaitEnd(exports.find(archiveId, exportId).orElseThrow());

        authenticated().header("Accept", "text/event-stream").get(path(archiveId) + "/AAAAAAAAAAAAAAAAAAAAAA/events")
                .then().statusCode(404);
        given().header("Accept", "text/event-stream").get(path(archiveId) + "/" + exportId + "/events")
                .then().statusCode(401).body(not(containsString("folder")));
    }

    // --- Cancelling an export

    @Test
    void cancelWhileRunning() throws Exception {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));
        Files.writeString(target.resolve("notes.txt"), "notes");
        holdExports();
        String exportId = start(archiveId, target).then().statusCode(202).extract().path("exportId");
        hold.awaitHeld();

        authenticated().delete(path(archiveId) + "/" + exportId).then().statusCode(204);
        hold.release();

        assertInstanceOf(ExportState.Cancelled.class, awaitEnd(exports.find(archiveId, exportId).orElseThrow()));
        assertEquals(List.of("notes.txt"), names(target));
    }

    @Test
    void cancelAfterDone() throws Exception {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));
        String exportId = start(archiveId, target).then().statusCode(202).extract().path("exportId");
        Export export = exports.find(archiveId, exportId).orElseThrow();
        awaitEnd(export);

        authenticated().delete(path(archiveId) + "/" + exportId).then().statusCode(204);

        assertInstanceOf(ExportState.Done.class, export.state());
        assertTrue(Files.exists(target.resolve("SampleSchema/TSIMPLE.html")));
    }

    @Test
    void cancelWithoutSession() throws Exception {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));
        holdExports();
        String exportId = start(archiveId, target).then().statusCode(202).extract().path("exportId");
        hold.awaitHeld();

        given().delete(path(archiveId) + "/" + exportId).then().statusCode(401);
        hold.release();

        assertInstanceOf(ExportState.Done.class, awaitEnd(exports.find(archiveId, exportId).orElseThrow()));
    }

    // --- Export ends with the app's windows

    @Test
    void shutdownDuringAnExport() throws Exception {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));
        Files.writeString(target.resolve("notes.txt"), "notes");
        holdExports();
        String exportId = start(archiveId, target).then().statusCode(202).extract().path("exportId");
        hold.awaitHeld();

        Thread shutdown = Thread.ofVirtual().start(() -> exports.onShutdown(null));
        // the shutdown asks for the cancel before the row hold lets the export see it
        Export export = exports.find(archiveId, exportId).orElseThrow();
        while (!export.cancelRequested()) {
            Thread.sleep(10);
        }
        hold.release();
        shutdown.join(WAIT.toMillis());

        assertFalse(shutdown.isAlive(), "the shutdown did not wait for the export to end");
        assertInstanceOf(ExportState.Cancelled.class, export.state());
        assertEquals(List.of("notes.txt"), names(target));
    }

    @Test
    void noSessionCannotEndAnExport() throws Exception {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));
        holdExports();
        String exportId = start(archiveId, target).then().statusCode(202).extract().path("exportId");
        hold.awaitHeld();

        given().delete("/api/archives/" + archiveId).then().statusCode(401);
        hold.release();

        assertInstanceOf(ExportState.Done.class, awaitEnd(exports.find(archiveId, exportId).orElseThrow()));
    }

    private void holdExports() {
        hold = new ExportFixtures.RowHold();
        exports.afterRow(hold);
    }

    private EventStreamClient events(String archiveId, String exportId) throws Exception {
        return EventStreamClient.open(Sessions.port(), path(archiveId) + "/" + exportId + "/events",
                Sessions.cookieName(), Sessions.cookieValue());
    }

    private JsonNode nextState(EventStreamClient stream) throws Exception {
        assertTrue(stream.awaitLine(line -> line.replace(" ", "").equals("event:state"), WAIT).isPresent(),
                "no state event");
        Optional<String> data = stream.awaitLine(line -> line.startsWith("data:"), WAIT);
        assertTrue(data.isPresent(), "no data line");
        return json.readTree(data.get().substring("data:".length()).trim());
    }

}
