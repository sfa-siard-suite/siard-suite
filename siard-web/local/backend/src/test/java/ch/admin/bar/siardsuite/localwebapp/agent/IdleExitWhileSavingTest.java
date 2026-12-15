package ch.admin.bar.siardsuite.localwebapp.agent;

import static ch.admin.bar.siardsuite.localwebapp.support.Sessions.authenticated;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import jakarta.inject.Inject;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siardsuite.localwebapp.support.EventStreamClient;
import ch.admin.bar.siardsuite.localwebapp.support.RecordingShutdown;
import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ChangeDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import ch.admin.bar.siardsuite.webcore.archive.MetadataWriter;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;

/**
 * Spec local-web-agent, requirement "Exit when no window is connected", scenario "Window closed while saving"
 * (design D14 of the change edit-archive-metadata), with a save slowed down to a few grace periods.
 */
@QuarkusTest
@TestProfile(IdleExitTest.ShortGrace.class)
class IdleExitWhileSavingTest {

    private static final Duration GRACE = IdleExitTest.GRACE;
    private static final Duration SAVE_DURATION = GRACE.multipliedBy(4);

    @Inject
    RecordingShutdown shutdown;

    @Inject
    ArchiveRegistry registry;

    @TempDir
    Path dir;

    @AfterEach
    void closeAll() {
        registry.closeAll();
    }

    @Test
    void windowClosedWhileSaving() throws Exception {
        EventStreamClient stream = EventStreamClient.open(Sessions.port(), Sessions.cookieName(),
                Sessions.cookieValue());
        assertTrue(stream.awaitLine(line -> line.startsWith("data:"), Duration.ofSeconds(2)).isPresent());
        shutdown.reset();
        SlowSave save = startSlowSave("a.siard", SAVE_DURATION, "saved while closing");
        stream.close();

        assertFalse(shutdown.awaitExit(SAVE_DURATION.minus(GRACE.dividedBy(2))), "agent exited during the save");
        assertTrue(save.saved().await(SAVE_DURATION.toMillis(), TimeUnit.MILLISECONDS), "the save did not end");
        assertTrue(shutdown.awaitExit(GRACE.plusSeconds(5)), "agent did not exit after the save");
        assertEquals(200, save.status().get(5, TimeUnit.SECONDS));

        registry.closeAll();
        Archive reopened = ArchiveImpl.newInstance();
        reopened.openReadOnly(save.file().toFile());
        try {
            assertEquals("saved while closing", reopened.getMetaData().getDescription());
        } finally {
            reopened.close();
        }
    }

    @Test
    void closeAllWaitsForARunningSave() throws Exception {
        SlowSave save = startSlowSave("b.siard", GRACE, "x");

        registry.closeAll();

        assertEquals(0, save.saved().getCount(), "closeAll returned before the save ended");
        assertEquals(0, registry.runningSaves());
        assertEquals(200, save.status().get(5, TimeUnit.SECONDS));
    }

    /** A save running in the background: its file, a latch for its writing having ended, and its status. */
    private record SlowSave(Path file, CountDownLatch saved, CompletableFuture<Integer> status) {
    }

    /**
     * Opens a copy of {@code sample.siard} named {@code fileName} and starts saving {@code description} as its
     * database description with a writer that waits {@code delay} before writing; returns once writing started.
     */
    private SlowSave startSlowSave(String fileName, Duration delay, String description) throws Exception {
        Path file = Files.copy(Path.of(System.getProperty("siard.testfiles"), "sample.siard"), dir.resolve(fileName));
        CountDownLatch writing = new CountDownLatch(1);
        CountDownLatch saved = new CountDownLatch(1);
        QuarkusMock.installMockForType(new MetadataWriter() {
            @Override
            public void write(Path target, List<ChangeDto> changes) throws IOException {
                writing.countDown();
                try {
                    Thread.sleep(delay.toMillis());
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
                super.write(target, changes);
                saved.countDown();
            }
        }, MetadataWriter.class);
        String id = authenticated().contentType("application/json").body(Map.of("path", file.toString()))
                .post("/api/archive-files").then().statusCode(201).extract().path("archiveId");
        String revision = authenticated().get("/api/archives/" + id).then().extract().path("revision");
        Map<String, Object> body = Map.of("revision", revision,
                "changes", List.of(Map.of("path", "", "field", "description", "value", description)));
        CompletableFuture<Integer> status = CompletableFuture.supplyAsync(() -> authenticated()
                .contentType("application/json").body(body).post("/api/archives/" + id + "/metadata").statusCode());
        assertTrue(writing.await(5, TimeUnit.SECONDS), "the save did not start");
        return new SlowSave(file, saved, status);
    }
}
