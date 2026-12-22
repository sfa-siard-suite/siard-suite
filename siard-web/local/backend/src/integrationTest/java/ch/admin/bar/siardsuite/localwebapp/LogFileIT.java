package ch.admin.bar.siardsuite.localwebapp;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.net.http.HttpResponse;
import java.nio.file.FileSystems;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

/** Spec requirements "Log file per run" and "No launch token in the log file", on the packaged agent. */
class LogFileIT {

    private static final String NAME = "siard-suite-local-\\d{4}-\\d{2}-\\d{2}T\\d{2}-\\d{2}-\\d{2}-%d\\.log";

    @TempDir
    Path dir;

    @Test
    void startedAgentWritesItsFile() throws Exception {
        try (PackagedAgent agent = PackagedAgent.start()) {
            Path file = awaitSingleFile(agent.logDirectory());

            assertTrue(file.getFileName().toString().matches(NAME.formatted(agent.processHandle().pid())),
                    "named with start time and pid: " + file.getFileName());
            awaitContent(file, "Listening on");
        }
    }

    @Test
    void twoInstancesWriteTwoFiles() throws Exception {
        String shared = "-Dsiard.agent.log-directory=" + dir;
        try (PackagedAgent first = PackagedAgent.start(shared); PackagedAgent second = PackagedAgent.start(shared)) {
            List<String> names = awaitFiles(dir, 2);

            assertTrue(names.stream().anyMatch(name -> name.matches(NAME.formatted(first.processHandle().pid()))));
            assertTrue(names.stream().anyMatch(name -> name.matches(NAME.formatted(second.processHandle().pid()))));
        }
    }

    @Test
    void tokenOnlyOnTheConsole() throws Exception {
        try (PackagedAgent agent = PackagedAgent.start()) {
            assertTrue(agent.output().stream().anyMatch(line -> line.contains(agent.token())), "token on the console");
            Path file = awaitSingleFile(agent.logDirectory());
            awaitContent(file, "Listening on");
            String cookie = agent.sessionCookie();

            assertFalse(Files.readString(file).contains(agent.token()), "no token in the file");
            HttpResponse<String> tail = agent.get("/api/log", "Cookie", cookie);
            assertEquals(200, tail.statusCode());
            assertFalse(tail.body().contains(agent.token()), "no token in GET /api/log");
            HttpResponse<String> download = agent.get("/api/log/file", "Cookie", cookie);
            assertEquals(200, download.statusCode());
            assertFalse(download.body().contains("token="), "Token not in the downloaded file");
        }
    }

    @Test
    void folderReadableOnlyByTheUser() throws Exception {
        assumeTrue(FileSystems.getDefault().supportedFileAttributeViews().contains("posix"));
        Path appData = dir.resolve("siard-suite-web");
        Path logs = appData.resolve("logs");

        try (PackagedAgent agent = PackagedAgent.start("-Dsiard.agent.log-directory=" + logs)) {
            awaitSingleFile(logs);

            assertEquals("rwx------", PosixFilePermissions.toString(Files.getPosixFilePermissions(appData)));
            assertEquals("rwx------", PosixFilePermissions.toString(Files.getPosixFilePermissions(logs)));
        }
    }

    @Test
    void sizeCap() throws Exception {
        // a 10 kB cap and debug output, so the start alone passes the cap more than twice
        try (PackagedAgent agent = PackagedAgent.start(
                "-Dquarkus.log.file.rotation.max-file-size=10K", "-Dquarkus.log.level=DEBUG")) {
            Path file = awaitSingleFile(agent.logDirectory());
            awaitContent(file, "Listening on");
            Path backup = file.resolveSibling(file.getFileName() + ".1");

            assertTrue(Files.exists(backup), "rotated once at least");
            assertFalse(Files.exists(file.resolveSibling(file.getFileName() + ".2")), "only one backup");
            // the handler rotates before a record once the file passed the cap, so a file holds at
            // most the cap plus its last record (a record can span lines, e.g. a stack trace)
            assertAtMostCapPlusLastRecord(backup, 10 * 1024);
            assertAtMostCapPlusLastRecord(file, 10 * 1024);
        }
    }

    private static void assertAtMostCapPlusLastRecord(Path file, long cap) throws IOException {
        byte[] content = Files.readAllBytes(file);
        String text = new String(content, java.nio.charset.StandardCharsets.UTF_8);
        // every record starts with its date at the beginning of a line
        java.util.regex.Matcher start = java.util.regex.Pattern.compile("(?m)^\\d{4}-\\d{2}-\\d{2} ").matcher(text);
        int lastStart = 0;
        while (start.find()) {
            lastStart = start.start();
        }
        long beforeLastRecord = text.substring(0, lastStart).getBytes(java.nio.charset.StandardCharsets.UTF_8).length;
        assertTrue(beforeLastRecord <= cap, file.getFileName() + ": " + beforeLastRecord + " bytes before its last record");
    }

    private static Path awaitSingleFile(Path folder) throws Exception {
        List<String> names = awaitFiles(folder, 1);
        return folder.resolve(names.get(0));
    }

    /** Waits until the folder holds {@code count} {@code .log} files and returns their names. */
    private static List<String> awaitFiles(Path folder, int count) throws Exception {
        Instant deadline = Instant.now().plus(Duration.ofSeconds(10));
        List<String> names = List.of();
        while (Instant.now().isBefore(deadline)) {
            if (Files.isDirectory(folder)) {
                try (Stream<Path> entries = Files.list(folder)) {
                    names = entries.map(path -> path.getFileName().toString())
                            .filter(name -> name.endsWith(".log")).sorted().toList();
                }
                if (names.size() == count) {
                    return names;
                }
            }
            Thread.sleep(100);
        }
        throw new AssertionError("expected " + count + " log files in " + folder + ", found " + names);
    }

    private static void awaitContent(Path file, String text) throws Exception {
        Instant deadline = Instant.now().plus(Duration.ofSeconds(10));
        while (Instant.now().isBefore(deadline)) {
            if (readQuietly(file).contains(text)) {
                return;
            }
            Thread.sleep(100);
        }
        throw new AssertionError(file + " does not contain " + text);
    }

    private static String readQuietly(Path file) {
        try {
            return new String(Files.readAllBytes(file), java.nio.charset.StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }
}
