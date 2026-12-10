package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siardsuite.webcore.archive.SaveFailures.Phase;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.AccessDeniedException;
import java.nio.file.FileSystemException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Design D15 of the change edit-archive-metadata: the cause of a failed save, from the file's state after the
 * error. Free space is passed in, so a full disk is simulated.
 */
class SaveFailuresTest {

    private static final long PLENTY = Long.MAX_VALUE;

    @TempDir
    Path folder;

    @Test
    void diskFull() throws IOException {
        Path file = Files.write(folder.resolve("a.siard"), new byte[1000]);

        assertEquals(SaveFailures.DISK_FULL,
                SaveFailures.cause(file, new IOException("No space left on device"), Phase.WRITING, 10));
    }

    @Test
    void missing() {
        Path file = folder.resolve("gone.siard");

        assertEquals(SaveFailures.MISSING, SaveFailures.cause(file, new IOException("x"), Phase.WRITING, PLENTY));
        assertEquals(SaveFailures.MISSING,
                SaveFailures.cause(file, new NoSuchFileException(file.toString()), Phase.OPENING, PLENTY));
    }

    @Test
    void accessDenied() throws IOException {
        Path file = Files.write(folder.resolve("a.siard"), new byte[10]);

        assertEquals(SaveFailures.READ_ONLY,
                SaveFailures.cause(file, new AccessDeniedException(file.toString()), Phase.OPENING, PLENTY));
    }

    @Test
    void fileSystemErrorWhileOpeningIsInUse() throws IOException {
        Path file = Files.write(folder.resolve("a.siard"), new byte[10]);

        assertEquals(SaveFailures.IN_USE,
                SaveFailures.cause(file, new FileSystemException(file.toString()), Phase.OPENING, PLENTY));
        assertEquals(SaveFailures.OTHER,
                SaveFailures.cause(file, new FileSystemException(file.toString()), Phase.WRITING, PLENTY));
    }

    @Test
    void otherWhenNothingExplainsIt() throws IOException {
        Path file = Files.write(folder.resolve("a.siard"), new byte[10]);

        assertEquals(SaveFailures.OTHER, SaveFailures.cause(file, new IOException("x"), Phase.WRITING, PLENTY));
        assertEquals(SaveFailures.OTHER, SaveFailures.cause(file, new IOException("x"), Phase.WRITING, -1));
    }
}
