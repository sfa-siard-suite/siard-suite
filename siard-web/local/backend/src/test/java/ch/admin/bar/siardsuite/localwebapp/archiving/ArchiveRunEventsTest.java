package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siardsuite.localwebapp.support.EventStreamClient;
import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.specification.RequestSpecification;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.RUNS;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.awaitState;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.request;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec local-web-archive-run, requirement "Run state for every window"; "No run" is in {@code EventStreamTest}. */
@QuarkusTest
class ArchiveRunEventsTest extends ArchiveRunTestBase {

    private static final Duration WAIT = Duration.ofSeconds(20);

    @Test
    void progressUntilDone() throws Exception {
        String preview = readyPreview();
        try (EventStreamClient stream = open()) {
            writing.countDown();
            String run = startRun(request(preview, "full", folder.resolve("a.siard")));

            List<JsonNode> states = statesUntilEnd(stream, run);

            assertEquals("structure", states.getFirst().path("phase").asText());
            assertEquals(0, states.getFirst().path("percent").asInt());
            JsonNode last = states.removeLast();
            assertEquals("done", last.path("state").asText());
            assertEquals(8, last.path("records").asInt());
            assertEquals(100, states.getLast().path("percent").asInt());
            assertTrue(states.stream().anyMatch(state -> state.path("table").asText().equals("orders")
                    && state.path("schema").asText().equals("public") && state.path("tablesDone").asInt() == 1
                    && state.path("tablesTotal").asInt() == 2), states.toString());
            assertPercentNeverDecreases(states);
            assertTrue(stream.awaitLine(line -> line.contains("\"done\""), Duration.ofSeconds(1)).isEmpty(),
                    "the end was sent twice");
        }
    }

    @Test
    void newWindow() throws Exception {
        String run = startRun(request(readyPreview(), "full", folder.resolve("a.siard")));
        awaitPercent(run, 40);

        try (EventStreamClient second = open()) {
            assertEquals("connected", next(second).path("type").asText());
            JsonNode event = next(second);
            assertEquals("archiveRun", event.path("type").asText());
            assertEquals(run, event.path("run").path("runId").asText());
            assertEquals("shop", event.path("run").path("dbName").asText());
            assertEquals("full", event.path("run").path("kind").asText());
            assertEquals(folder.resolve("a.siard").toString(), event.path("run").path("path").asText());
            assertFalse(event.path("run").path("seen").asBoolean(true));
            assertEquals(40, event.path("run").path("state").path("percent").asInt());
        }
    }

    @Test
    void seenAndCancellingAreSent() throws Exception {
        String run = startRun(request(readyPreview(), "full", folder.resolve("a.siard")));
        awaitPercent(run, 40);
        try (EventStreamClient stream = open()) {
            Sessions.authenticated().delete(RUNS + "/" + run).then().statusCode(204);
            assertTrue(stream.awaitLine(line -> line.contains("\"cancelling\":true"), WAIT).isPresent());
            assertTrue(stream.awaitLine(line -> line.contains("\"cancelled\""), WAIT).isPresent());

            Sessions.authenticated().put(RUNS + "/" + run + "/seen").then().statusCode(204);
            assertTrue(stream.awaitLine(line -> line.contains("\"seen\":true"), WAIT).isPresent());
        }
    }

    @Test
    void enteredValuesAreNotBroadcast() throws Exception {
        String preview = readyPreview();
        try (EventStreamClient stream = open()) {
            String run = startRun(request(preview, "metadata", folder.resolve("a.siard")));
            // each line is read by awaitLine, so a line with the value would be found before the end
            Optional<String> found = stream.awaitLine(
                    line -> line.contains("City archive") || (line.contains(run) && line.contains("\"done\"")), WAIT);
            assertTrue(found.isPresent(), "the run did not end");
            assertFalse(found.get().contains("City archive"), found.get());
        }
    }

    @Test
    void runStateWithoutASession() throws Exception {
        String run = startRun(request(readyPreview(), "full", folder.resolve("a.siard")));
        for (RequestSpecification request : withoutSession()) {
            request.get("/api/events").then().statusCode(401).body(not(containsString(run)));
        }
        writing.countDown();
        awaitState(run, "done");
    }

    private static EventStreamClient open() throws Exception {
        return EventStreamClient.open(Sessions.port(), Sessions.cookieName(), Sessions.cookieValue());
    }

    private static JsonNode next(EventStreamClient stream) throws Exception {
        String line = stream.awaitLine(data -> data.startsWith("data:"), WAIT).orElseThrow();
        return new ObjectMapper().readTree(line.substring("data:".length()));
    }

    private static List<JsonNode> statesUntilEnd(EventStreamClient stream, String run) throws Exception {
        List<JsonNode> states = new ArrayList<>();
        while (states.isEmpty() || states.getLast().path("state").asText().equals("running")) {
            JsonNode event = next(stream);
            if (event.path("run").path("runId").asText().equals(run)) {
                states.add(event.path("run").path("state"));
            }
        }
        return states;
    }

    private static void assertPercentNeverDecreases(List<JsonNode> states) {
        for (int i = 1; i < states.size(); i++) {
            JsonNode before = states.get(i - 1);
            JsonNode state = states.get(i);
            assertTrue(!before.path("phase").equals(state.path("phase"))
                    || before.path("percent").asInt() <= state.path("percent").asInt(), states.toString());
        }
    }
}
