package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siardsuite.localwebapp.agent.IdleExitTest;
import ch.admin.bar.siardsuite.localwebapp.support.EventStreamClient;
import ch.admin.bar.siardsuite.localwebapp.support.RecordingShutdown;
import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import io.quarkus.runtime.ShutdownEvent;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;
import io.restassured.specification.RequestSpecification;
import jakarta.enterprise.event.Event;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.RUNS;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.get;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.request;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * What happens to a run when its windows are closed (design D11). The test application keeps running when the agent
 * would exit, so the test delivers the shutdown event itself.
 */
@QuarkusTest
@TestProfile(IdleExitTest.ShortGrace.class)
class ArchiveRunExitTest extends ArchiveRunTestBase {

    @Inject
    RecordingShutdown shutdown;

    @Inject
    ArchiveRuns runs;

    @Inject
    Event<ShutdownEvent> shutdownEvent;

    @Test
    void lastWindowClosed() throws Exception {
        // the database is busy, so the connection must be closed at once and not after 10 seconds
        queryHangs = true;
        photoTables = new String[]{"customer"};
        String run;
        try (EventStreamClient window = openWindow()) {
            run = startRunWithLobFolder();
            assertEquals(List.of("a.siard.part", "a_lobs.part"), names(folder));
        }
        assertTrue(shutdown.awaitExit(IdleExitTest.GRACE.plusSeconds(5)), "the agent did not exit");
        Instant start = Instant.now();
        // to every observer, as on a real exit: if the registry came before the run, it would wait 30 seconds for the
        // archive the run uses
        shutdownEvent.fire(new ShutdownEvent());

        assertEquals(List.of(), names(folder), "the shutdown did not wait for the clean-up");
        assertTrue(Duration.between(start, Instant.now()).compareTo(Duration.ofSeconds(5)) < 0, "waited too long");
        assertEquals(0, registry.size(), "the registry did not close its archives");
        assertTrue(closed.get(0).get());
        get(run).then().body("state.state", equalTo("cancelled"));
    }

    @Test
    void reloadWithinTheGracePeriod() throws Exception {
        String run;
        try (EventStreamClient window = openWindow()) {
            run = startRunWithLobFolder();
        }
        try (EventStreamClient reloaded = openWindow()) {
            assertFalse(shutdown.awaitExit(IdleExitTest.GRACE.multipliedBy(2)), "the agent exited");
            get(run).then().body("state.state", equalTo("running")).body("state.cancelling", equalTo(false));
        }
    }

    @Test
    void requestsWithoutASession() throws Exception {
        String run;
        try (EventStreamClient window = openWindow()) {
            run = startRunWithLobFolder();
        }
        boolean exited = false;
        Instant end = Instant.now().plus(IdleExitTest.GRACE.plusSeconds(5));
        while (!exited && Instant.now().isBefore(end)) {
            for (RequestSpecification request : withoutSession()) {
                request.get("/api/events").then().statusCode(401);
            }
            for (RequestSpecification request : withoutSession()) {
                request.get(RUNS + "/" + run).then().statusCode(401);
            }
            exited = shutdown.awaitExit(Duration.ofMillis(100));
        }
        assertTrue(exited, "the agent did not exit");

        runs.onShutdown(new ShutdownEvent());
        assertEquals(List.of(), names(folder));
    }

    @Test
    void shutdownAfterTheEnd() throws Exception {
        writing.countDown();
        String run = startRun(request(readyPreview(), "full", folder.resolve("a.siard")));
        ArchiveRunFixtures.awaitState(run, "done");

        runs.onShutdown(new ShutdownEvent());

        assertEquals(List.of("a.siard"), names(folder));
    }

    private String startRunWithLobFolder() throws Exception {
        Map<String, Object> request = request(readyPreview(), "full", folder.resolve("a.siard"));
        String run = startRun(with(request, "storeLobsExternally", true));
        awaitPercent(run, 40);
        return run;
    }

    private EventStreamClient openWindow() throws Exception {
        EventStreamClient window = EventStreamClient.open(Sessions.port(), Sessions.cookieName(),
                Sessions.cookieValue());
        assertTrue(window.awaitLine(line -> line.startsWith("data:"), Duration.ofSeconds(2)).isPresent());
        shutdown.reset();
        return window;
    }
}
