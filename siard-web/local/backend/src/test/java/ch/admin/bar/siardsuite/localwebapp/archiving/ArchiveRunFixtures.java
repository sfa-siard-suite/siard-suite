package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import io.restassured.http.ContentType;
import io.restassured.response.Response;

import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertTrue;

/** Requests of {@code /api/archive-runs} as the metadata page sends them. */
final class ArchiveRunFixtures {

    static final String RUNS = "/api/archive-runs";

    private ArchiveRunFixtures() {
    }

    /** A valid request that tests change. */
    static Map<String, Object> request(String previewId, String kind, Path target) {
        Map<String, Object> request = new HashMap<>();
        request.put("previewId", previewId);
        request.put("kind", kind);
        request.put("path", target.toString());
        request.put("metadata", new HashMap<>(Map.of("dataOwner", "City archive", "dataOriginTimespan", "1998-2020")));
        request.put("storeLobsExternally", false);
        request.put("viewsAsTables", false);
        return request;
    }

    static Response post(Map<String, Object> request) {
        return Sessions.authenticated().contentType(ContentType.JSON).body(request).post(RUNS);
    }

    static String start(Map<String, Object> request) {
        return post(request).then().statusCode(202).extract().path("runId");
    }

    static Response get(String runId) {
        return Sessions.authenticated().get(RUNS + "/" + runId);
    }

    /** Waits until the run has ended and returns its answer. */
    static Response awaitEnd(String runId, Duration timeout) throws InterruptedException {
        Instant end = Instant.now().plus(timeout);
        while (Instant.now().isBefore(end)) {
            Response run = get(runId);
            if (!"running".equals(run.path("state.state"))) {
                return run;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("the run did not end within " + timeout);
    }

    static String awaitState(String runId, String state) throws InterruptedException {
        String actual = awaitEnd(runId, Duration.ofSeconds(20)).path("state.state");
        assertTrue(state.equals(actual), "expected " + state + ", was " + actual);
        return actual;
    }
}
