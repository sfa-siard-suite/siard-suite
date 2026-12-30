package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siardsuite.localwebapp.preview.LogCapture;
import ch.admin.bar.siardsuite.localwebapp.preview.PreviewState;
import ch.admin.bar.siardsuite.localwebapp.support.EventStreamClient;
import ch.admin.bar.siardsuite.localwebapp.support.MutableClock;
import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import io.restassured.response.Response;
import io.restassured.specification.RequestSpecification;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.RUNS;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.awaitState;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.get;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.request;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec local-web-archive-run: "Cancel a run", "Database connection of a run", "Failures name their cause" and what a
 * cancelled or failed run leaves in "The target file is complete or untouched".
 */
@QuarkusTest
class ArchiveRunEndTest extends ArchiveRunTestBase {

    private static final String PASSWORD = "S3cret-run!";

    @Inject
    MutableClock clock;

    // --- Cancel a run

    @Test
    void cancelWhileRecordsAreRead() throws Exception {
        String preview = readyPreview();
        Files.writeString(folder.resolve("notes.txt"), "notes");
        Path target = Files.writeString(folder.resolve("old.siard"), "older archive");
        String run = startRun(request(preview, "full", target));
        awaitPercent(run, 40);

        cancel(run);
        awaitState(run, "cancelled");

        assertEquals(List.of("notes.txt", "old.siard"), names(folder));
        assertEquals("notes", Files.readString(folder.resolve("notes.txt")));
        assertEquals("older archive", Files.readString(target));
        assertReady(preview);
        assertFalse(closed.get(0).get());
    }

    // takes longer than the 10 seconds after which the agent closes the connection of a running query
    @Test
    void slowCleanUpAfterACancelKeepsTheConnection() throws Exception {
        cleanUpIsSlow = true;
        String preview = readyPreview();
        String run = startRun(request(preview, "full", folder.resolve("a.siard")));
        awaitPercent(run, 40);

        cancel(run);
        awaitState(run, "cancelled");

        assertEquals(List.of(), names(folder));
        assertReady(preview);
        assertFalse(closed.get(0).get());
    }

    // takes the 10 seconds after which the agent closes the connection
    @Test
    void cancelDuringALongQuery() throws Exception {
        queryHangs = true;
        String preview = readyPreview();
        String archive = "/api/archives/" + archiveId(preview);
        String run = startRun(request(preview, "full", folder.resolve("a.siard")));
        awaitPercent(run, 40);

        Instant start = Instant.now();
        cancel(run);
        get(run).then().body("state.state", equalTo("running")).body("state.cancelling", equalTo(true));
        awaitState(run, "cancelled");

        Duration duration = Duration.between(start, Instant.now());
        assertTrue(duration.compareTo(ArchiveRuns.CANCEL_TIMEOUT) >= 0, "closed early: " + duration);
        assertTrue(duration.compareTo(Duration.ofSeconds(20)) < 0, "took " + duration);
        assertTrue(closed.get(0).get());
        assertEquals(List.of(), names(folder));
        Sessions.authenticated().get(archive).then().statusCode(404);
    }

    @Test
    void cancelAfterTheEnd() throws Exception {
        String run = startRun(request(readyPreview(), "metadata", folder.resolve("a.siard")));
        awaitState(run, "done");

        cancel(run);

        get(run).then().body("state.state", equalTo("done"));
        assertEquals(List.of("a.siard"), names(folder));
    }

    // --- Database connection of a run

    @Test
    void runLongerThanTheIdleTimeout() throws Exception {
        String run = startRun(request(readyPreview(), "full", folder.resolve("a.siard")));
        awaitPercent(run, 40);

        clock.advance(Duration.ofMinutes(31));
        registry.evictIdle();
        assertFalse(closed.get(0).get());

        writing.countDown();
        awaitState(run, "done");
    }

    @Test
    void closedAfterSuccess() throws Exception {
        String preview = readyPreview();
        String archive = "/api/archives/" + archiveId(preview);
        writing.countDown();
        awaitState(startRun(request(preview, "full", folder.resolve("a.siard"))), "done");

        Sessions.authenticated().get(archive).then().statusCode(404);
        assertTrue(closed.get(0).get());
        assertFalse(Files.exists(previewFiles.get(0)));
    }

    @Test
    void tryAgainAfterACancel() throws Exception {
        String preview = readyPreview();
        String first = startRun(request(preview, "full", folder.resolve("a.siard")));
        cancel(first);
        awaitState(first, "cancelled");

        for (RequestSpecification request : withoutSession()) {
            request.contentType(ContentType.JSON).body(request(preview, "full", folder.resolve("a.siard")))
                    .post(RUNS).then().statusCode(401);
        }
        assertReady(preview);

        writing.countDown();
        awaitState(startRun(request(preview, "full", folder.resolve("a.siard"))), "done");
        assertEquals(1, previewFiles.size(), "connected again");
    }

    @Test
    void idleTimeoutStartsAgainAfterACancel() throws Exception {
        String preview = readyPreview();
        String run = startRun(request(preview, "full", folder.resolve("a.siard")));
        clock.advance(Duration.ofMinutes(31));
        cancel(run);
        awaitState(run, "cancelled");

        clock.advance(Duration.ofMinutes(29));
        registry.evictIdle();
        assertFalse(closed.get(0).get(), "closed before the 30 minutes had passed");

        clock.advance(Duration.ofMinutes(2));
        registry.evictIdle();
        assertTrue(closed.get(0).get());
    }

    @Test
    void connectionBroken() throws Exception {
        String preview = readyPreview();
        String archive = "/api/archives/" + archiveId(preview);
        failing = true;
        failure = new SQLException("terminating connection", "57P01");
        String run = startRun(request(preview, "full", folder.resolve("a.siard")));
        awaitPercent(run, 40);

        closed.get(0).set(true);
        writing.countDown();
        awaitState(run, "failed");

        get(run).then().body("state.problem", equalTo("connection-lost")).body("state.table", equalTo("orders"));
        Sessions.authenticated().get(archive).then().statusCode(404);
    }

    // --- Failures

    @Test
    void failureWhileLargeObjectsAreRead() throws Exception {
        photoTables = new String[]{"customer"};
        unreadableTable = "customer";
        failure = new SQLException("permission denied", "42501");
        List<String> temporaryFiles = temporaryFiles();
        String preview = readyPreview();

        String run = startRun(request(preview, "full", folder.resolve("a.siard")));
        awaitState(run, "failed");

        get(run).then().body("state.problem", equalTo("access-denied"))
                .body("state.schema", equalTo("public")).body("state.table", equalTo("customer"));
        assertEquals(List.of(), names(folder));
        assertEquals(temporaryFiles, temporaryFiles());
        assertReady(preview);
    }

    @Test
    void anotherRunCanStartAfterTheCleanUpFailed() throws Exception {
        photoTables = new String[]{"customer"};
        failing = true;
        listingFails = true;
        writing.countDown();
        String preview = readyPreview();
        String run = startRun(with(request(preview, "full", folder.resolve("a.siard")), "storeLobsExternally", true));
        awaitState(run, "failed");

        failing = false;
        listingFails = false;
        assertReady(preview);
        awaitState(startRun(request(preview, "full", folder.resolve("b.siard"))), "done");
    }

    // siard-cmd counts every table's rows while it reads the structure, so a missing permission shows there first
    @Test
    void failureWhileTheStructureIsRead() throws Exception {
        uncountable = true;
        failure = new SQLException("permission denied", "42501");

        String run = startRun(request(readyPreview(), "full", folder.resolve("a.siard")));
        awaitState(run, "failed");

        get(run).then().body("state.problem", equalTo("access-denied")).body("state.table", equalTo("orders"));
        assertEquals(List.of(), names(folder));
    }

    @Test
    void incompleteFileCannotBeCreated() throws Exception {
        // a folder with content has the name of the incomplete file
        Files.writeString(Files.createDirectory(folder.resolve("a.siard.part")).resolve("notes.txt"), "notes");

        String run = startRun(request(readyPreview(), "full", folder.resolve("a.siard")));
        awaitState(run, "failed");

        get(run).then().body("state.problem", equalTo("target-not-writable")).body("state.table", equalTo(null));
        assertEquals(List.of("a.siard.part"), names(folder));
        assertEquals("notes", Files.readString(folder.resolve("a.siard.part/notes.txt")));
    }

    // Windows cannot delete a file that is still open; on Linux the open files are looked up. On macOS this does not
    // prove that the file was closed: an open file can be deleted there, and there is no /proc to look it up
    @Test
    void archiveCannotBeClosed() throws Exception {
        closingFails = true;
        writing.countDown();
        Path target = folder.resolve("a.siard");

        String run = startRun(request(readyPreview(), "full", target));
        awaitState(run, "failed");

        get(run).then().body("state.problem", equalTo("other")).body("state.table", equalTo(null));
        assertEquals(List.of(), names(folder));
        assertFalse(openFiles().stream().anyMatch(file -> file.contains("a.siard.part")), openFiles().toString());
    }

    @Test
    void nothingLeaks() throws Exception {
        password = PASSWORD;
        failing = true;
        failure = new SQLException("could not read: password=" + PASSWORD, "XX000");
        writing.countDown();
        LogCapture log = new LogCapture();
        log.start();
        try (EventStreamClient stream = EventStreamClient.open(Sessions.port(), Sessions.cookieName(),
                Sessions.cookieValue())) {
            String run = startRun(request(readyPreview(), "full", folder.resolve("a.siard")));
            awaitState(run, "failed");

            // each line is read by awaitLine, so a line with the password would be found before the end
            String found = stream.awaitLine(line -> line.contains(PASSWORD)
                    || (line.contains(run) && line.contains("\"failed\"")), Duration.ofSeconds(20)).orElseThrow();
            assertFalse(found.contains(PASSWORD), found);

            get(run).then().body("state.problem", equalTo("other")).body(not(containsString(PASSWORD)));
            assertTrue(log.entries().stream().anyMatch(entry -> entry.contains("Archive run failed: other")
                    && entry.contains("XX000") && entry.contains("public.orders")), log.entries().toString());
            assertTrue(log.entries().stream().noneMatch(entry -> entry.contains(PASSWORD)), "password in the log");
            for (RequestSpecification request : withoutSession()) {
                request.get(RUNS + "/" + run).then().statusCode(401).body(not(containsString("problem\":\"")));
            }
        } finally {
            log.stop();
        }
    }

    private String archiveId(String preview) {
        return ((PreviewState.Ready) previews.find(preview).orElseThrow().state()).archiveId();
    }

    private static void cancel(String run) {
        Response answer = Sessions.authenticated().delete(RUNS + "/" + run);
        assertEquals(204, answer.statusCode());
    }

    /** The files this process has open, on Linux only. */
    private static List<String> openFiles() throws IOException {
        Path descriptors = Path.of("/proc/self/fd");
        List<String> files = new ArrayList<>();
        if (Files.isDirectory(descriptors)) {
            for (String descriptor : names(descriptors)) {
                try {
                    files.add(Files.readSymbolicLink(descriptors.resolve(descriptor)).toString());
                } catch (IOException closedMeanwhile) {
                    // listing the folder opened this one
                }
            }
        }
        return files;
    }

    /** What siard-api has in the temporary folder. */
    private static List<String> temporaryFiles() throws IOException {
        return names(Path.of(System.getProperty("java.io.tmpdir"))).stream()
                .filter(name -> name.startsWith("siard") && !name.startsWith("siard-suite")).toList();
    }
}
