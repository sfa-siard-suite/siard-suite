package ch.admin.bar.siardsuite.localwebapp.preview;

import ch.admin.bar.siardsuite.localwebapp.support.EventStreamClient;
import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.RestAssured;
import io.restassured.http.ContentType;
import jakarta.inject.Inject;
import org.jboss.logmanager.ExtLogRecord;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.logging.Handler;
import java.util.logging.LogRecord;
import java.util.logging.Logger;
import java.util.stream.Stream;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec "Connection failures are classified" without Docker, with the real loader, and the
 * password scenarios of "Passwords are never stored".
 */
@QuarkusTest
class PreviewFailuresTest {

    private static final String PASSWORD = "S3cret-preview!";

    private final List<String> log = new CopyOnWriteArrayList<>();
    private final Handler capture = new Handler() {
        @Override
        public void publish(LogRecord entry) {
            String message = entry instanceof ExtLogRecord ext ? ext.getFormattedMessage() : entry.getMessage();
            StringWriter thrown = new StringWriter();
            if (entry.getThrown() != null) {
                entry.getThrown().printStackTrace(new PrintWriter(thrown));
            }
            log.add(message + " " + thrown);
        }

        @Override
        public void flush() {
        }

        @Override
        public void close() {
        }
    };

    @Inject
    DatabasePreviews previews;

    private String started;

    @BeforeEach
    void captureLog() {
        Logger.getLogger("").addHandler(capture);
    }

    @AfterEach
    void stopCapture() {
        Logger.getLogger("").removeHandler(capture);
        if (started != null) {
            Sessions.authenticated().delete("/api/database-previews/" + started);
        }
    }

    @Test
    void unknownHost() throws Exception {
        assertEquals(PreviewProblem.UNKNOWN_HOST, problemOf(failedEvent("no-such-host.invalid", "5432")));
    }

    @Test
    void nothingListensOnThePort() throws Exception {
        assertEquals(PreviewProblem.UNREACHABLE, problemOf(failedEvent("localhost", String.valueOf(freePort()))));
    }

    @Test
    void passwordNeverLeaksOnFailure() throws Exception {
        String event = failedEvent("localhost", String.valueOf(freePort()));

        assertFalse(event.contains(PASSWORD), event);
        assertTrue(log.stream().anyMatch(entry -> entry.contains("Database preview failed")), "failure not logged");
        assertTrue(log.stream().noneMatch(entry -> entry.contains(PASSWORD)), "password in the log");
    }

    @Test
    void errorsDiscloseNoPassword() {
        Sessions.authenticated().contentType(ContentType.JSON)
                .body(Map.of("dbmsId", "postgresql", "host", "localhost", "port", "0", "dbName", "shop",
                        "user", "admin", "password", PASSWORD))
                .post("/api/database-previews")
                .then().statusCode(400).body(not(containsString(PASSWORD)));
        assertTrue(log.stream().noneMatch(entry -> entry.contains(PASSWORD)), "password in the log");
    }

    @Test
    void previewRequestWithoutASession() {
        Map<String, String> request = Map.of("dbmsId", "postgresql", "host", "localhost", "port", "5432",
                "dbName", "shop", "user", "admin", "password", PASSWORD);
        RestAssured.given().contentType(ContentType.JSON).body(request).post("/api/database-previews")
                .then().statusCode(401);
        RestAssured.given().cookie(Sessions.cookieName(), "not-the-secret").contentType(ContentType.JSON)
                .body(request).post("/api/database-previews")
                .then().statusCode(401);
        assertTrue(log.stream().noneMatch(entry -> entry.contains("Database preview")), "database contacted");
        assertTrue(log.stream().noneMatch(entry -> entry.contains(PASSWORD)), "password in the log");
    }

    @Test
    void agentsStoredDataHoldsNoPassword() throws Exception {
        failedEvent("localhost", String.valueOf(freePort()));
        Sessions.authenticated().delete("/api/database-previews/" + started).then().statusCode(204);
        started = null;

        // the test profile keeps the agent's application database in java.io.tmpdir too
        byte[] password = PASSWORD.getBytes(StandardCharsets.UTF_8);
        try (Stream<Path> files = Files.walk(Path.of(System.getProperty("java.io.tmpdir")))) {
            List<Path> holding = files.filter(Files::isRegularFile)
                    .filter(file -> contains(file, password))
                    .toList();
            assertTrue(holding.isEmpty(), holding.toString());
        }
    }

    /** Starts a preview of the given server and returns the data of its final event. */
    private String failedEvent(String host, String port) throws Exception {
        started = Sessions.authenticated().contentType(ContentType.JSON)
                .body(Map.of("dbmsId", "postgresql", "host", host, "port", port, "dbName", "shop",
                        "user", "admin", "password", PASSWORD))
                .post("/api/database-previews")
                .then().statusCode(202)
                .extract().path("previewId");
        PreviewFixtures.awaitFinal(previews.find(started).orElseThrow());
        try (EventStreamClient stream = EventStreamClient.open(Sessions.port(),
                "/api/database-previews/" + started + "/events", Sessions.cookieName(), Sessions.cookieValue())) {
            Optional<String> data = stream.awaitLine(line -> line.startsWith("data:"), Duration.ofSeconds(10));
            assertTrue(data.isPresent(), "no event");
            String event = data.get().substring("data:".length()).trim();
            assertTrue(event.contains("\"failed\""), event);
            return event;
        }
    }

    private static String problemOf(String event) {
        return event.replaceAll(".*\"problem\":\"([^\"]+)\".*", "$1");
    }

    private static int freePort() throws IOException {
        try (ServerSocket socket = new ServerSocket(0)) {
            return socket.getLocalPort();
        }
    }

    private static boolean contains(Path file, byte[] text) {
        try {
            byte[] content = Files.readAllBytes(file);
            outer:
            for (int i = 0; i + text.length <= content.length; i++) {
                for (int j = 0; j < text.length; j++) {
                    if (content[i + j] != text[j]) {
                        continue outer;
                    }
                }
                return true;
            }
            return false;
        } catch (IOException unreadable) {
            return false;
        }
    }
}
