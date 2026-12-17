package ch.admin.bar.siardsuite.localwebapp.log;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec requirement "Old log files are removed", except the API scenario (LogResourceTest). */
class LogFilesTest {

    @TempDir
    Path folder;

    /** Log files of {@code count} runs, oldest first: one run per day of December, one per pid. */
    private List<Path> runs(int count) throws IOException {
        List<Path> files = new ArrayList<>();
        for (int run = 1; run <= count; run++) {
            String name = String.format("siard-suite-local-2026-%02d-%02dT10-00-00-%d.log",
                    run <= 28 ? 11 : 12, run <= 28 ? run : run - 28, 1000 + run);
            files.add(Files.writeString(folder.resolve(name), "run " + run));
        }
        return files;
    }

    private List<String> names() throws IOException {
        try (Stream<Path> entries = Files.list(folder)) {
            return entries.map(path -> path.getFileName().toString()).sorted().toList();
        }
    }

    @Test
    void olderRunsAreDeleted() throws IOException {
        List<Path> earlier = runs(25);
        // the second-oldest run also rotated once
        Path backup = Files.writeString(folder.resolve(earlier.get(1).getFileName() + ".1"), "backup");
        Path current = Files.writeString(folder.resolve("siard-suite-local-2026-12-17T08-00-00-42.log"), "now");

        LogFiles.removeOldRuns(folder, Files::delete);

        assertTrue(Files.exists(current));
        for (int run = 0; run < 25; run++) {
            // the 6 oldest go, the 19 newest earlier runs stay
            assertEquals(run >= 6, Files.exists(earlier.get(run)), "run " + (run + 1));
        }
        assertFalse(Files.exists(backup), "a deleted run's .1 file goes with it");
        assertEquals(20, names().size());
    }

    @Test
    void otherFilesStay() throws IOException {
        runs(30);
        Files.writeString(folder.resolve("notes.txt"), "mine");
        Files.createDirectory(folder.resolve("old"));

        LogFiles.removeOldRuns(folder, Files::delete);

        assertTrue(Files.exists(folder.resolve("notes.txt")));
        assertTrue(Files.isDirectory(folder.resolve("old")));
        assertEquals(22, names().size());
    }

    @Test
    void undeletableFileDoesNotStopTheOthers() throws IOException {
        List<Path> earlier = runs(25);
        Path stuck = earlier.get(0);
        Path denied = earlier.get(1);

        // returns normally, so the start goes on: an I/O error and an unchecked one
        LogFiles.removeOldRuns(folder, file -> {
            if (file.equals(stuck)) {
                throw new IOException("in use");
            }
            if (file.equals(denied)) {
                throw new SecurityException("denied");
            }
            Files.delete(file);
        });

        assertTrue(Files.exists(stuck));
        assertTrue(Files.exists(denied));
        for (int run = 2; run < 5; run++) {
            assertFalse(Files.exists(earlier.get(run)), "run " + (run + 1));
        }
        assertEquals(22, names().size());
    }
}
