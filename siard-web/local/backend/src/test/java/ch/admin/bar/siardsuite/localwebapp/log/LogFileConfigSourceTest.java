package ch.admin.bar.siardsuite.localwebapp.log;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.FileSystems;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.LocalDateTime;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

/** Name and folder of a run's log file (spec requirement "Log file per run"). */
class LogFileConfigSourceTest {

    private static final LocalDateTime START = LocalDateTime.of(2026, 12, 17, 9, 5, 3);

    @TempDir
    Path tempDir;

    @Test
    void nameHasStartTimeAndPid() {
        Path folder = tempDir.resolve("logs");

        Path file = LogFileConfigSource.createLogFilePath(
                Map.of(LogFileConfigSource.DIRECTORY_PROPERTY, folder.toString()), Map.of(), START, 4711);

        assertEquals(folder.resolve("siard-suite-local-2026-12-17T09-05-03-4711.log"), file);
        assertTrue(Files.isDirectory(folder));
    }

    @Test
    void environmentOverrideIsUsedWithoutTheProperty() {
        Path folder = tempDir.resolve("from-env");

        Path file = LogFileConfigSource.createLogFilePath(
                Map.of(), Map.of(LogFileConfigSource.DIRECTORY_ENV, folder.toString()), START, 1);

        assertEquals(folder, file.getParent());
    }

    @Test
    void foldersAreOwnerOnly() throws Exception {
        assumeTrue(FileSystems.getDefault().supportedFileAttributeViews().contains("posix"));
        Path appData = tempDir.resolve("siard-suite-web");
        Path folder = appData.resolve("logs");

        LogFileConfigSource.createLogFilePath(
                Map.of(LogFileConfigSource.DIRECTORY_PROPERTY, folder.toString()), Map.of(), START, 1);

        assertEquals("rwx------", PosixFilePermissions.toString(Files.getPosixFilePermissions(appData)));
        assertEquals("rwx------", PosixFilePermissions.toString(Files.getPosixFilePermissions(folder)));
    }
}
