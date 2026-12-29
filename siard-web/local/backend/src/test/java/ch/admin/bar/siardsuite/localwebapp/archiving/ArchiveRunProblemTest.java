package ch.admin.bar.siardsuite.localwebapp.archiving;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.IOException;
import java.nio.file.AccessDeniedException;
import java.nio.file.FileSystemException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.SQLException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeFalse;

/** The table of design D13, row by row. */
class ArchiveRunProblemTest {

    private static final IOException WITHOUT_A_PATH = new IOException("could not be written");

    @TempDir
    Path dir;

    private Path target;
    private ArchiveFiles files;

    @BeforeEach
    void runHasStarted() throws IOException {
        target = dir.resolve("mydb.siard");
        files = files(target, null);
        Files.createFile(files.incompleteSiardFile());
    }

    @Test
    void connectionLost() {
        assertEquals("connection-lost", of(new SQLException("lost", "08006")));
        assertEquals("connection-lost", of(new IOException(new SQLException("lost", "08003"))));
        // PostgreSQL's answer when it is shut down is not of class 08
        SQLException shutDown = new SQLException("terminating connection", "57P01");
        assertEquals("connection-lost", ArchiveRunProblem.of(shutDown, false, files));
        assertEquals("connection-lost", ArchiveRunProblem.of(new IOException("stream ended"), false, files));
    }

    @Test
    void accessDenied() {
        assertEquals("access-denied", of(new SQLException("postgresql, db2", "42501")));
        assertEquals("access-denied", of(new IOException(new SQLException("mysql", "42000", 1142))));
        assertEquals("access-denied", of(new SQLException("mssql", "S0005", 229)));
        assertEquals("access-denied", of(new SQLException("oracle", "42000", 1031)));
        assertEquals("access-denied", of(new SQLException("oracle", "42000", 942)));
    }

    @Test
    void diskFull() {
        assertTrue(ArchiveFiles.isNearlyFull(0));
        assertFalse(ArchiveFiles.isNearlyFull(1_000_000_000));
        assertFalse(ArchiveFiles.isNearlyFull(-1), "unknown");

        ArchiveFiles fullDisk = new ArchiveFiles(target, false, null, false, new FileMoves()) {
            @Override
            boolean isDiskNearlyFull() {
                return true;
            }
        };
        assertEquals("disk-full", ArchiveRunProblem.of(WITHOUT_A_PATH, true, fullDisk));
        assertEquals("other", ArchiveRunProblem.of(new SQLException("syntax", "42601"), true, fullDisk));
    }

    @Test
    void targetNotWritable() throws IOException {
        Path freeName = dir.resolve("mydb_2.siard");
        assertEquals("target-not-writable", of(new FileSystemException(files.incompleteSiardFile().toString(),
                freeName.toString(), "in use")));

        // siard-api's failure names no path
        Files.delete(files.incompleteSiardFile());
        assertEquals("target-not-writable", of(WITHOUT_A_PATH));
    }

    @Test
    void lobFolderNotWritable() throws IOException {
        Path parentFolder = Files.createDirectory(dir.resolve("lobs"));
        files = files(target, parentFolder);
        assertEquals("lob-folder-not-writable", of(new AccessDeniedException(
                parentFolder.resolve("mydb_lobs.part").resolve("public").toString())));
        assertEquals("other", of(WITHOUT_A_PATH));

        // siard-api's failure names no path
        assumeFalse(File.separatorChar == '\\', "Windows has no read-only folders");
        assertTrue(parentFolder.toFile().setWritable(false, false));
        try {
            assumeFalse(Files.isWritable(parentFolder), "running as a user who can write everywhere");
            assertEquals("lob-folder-not-writable", of(WITHOUT_A_PATH));
        } finally {
            parentFolder.toFile().setWritable(true, true);
        }
    }

    @Test
    void anythingElse() {
        assertEquals("other", of(new SQLException("syntax", "42601")));
        assertEquals("other", of(WITHOUT_A_PATH));
        assertEquals("other", of(new IllegalStateException()));
    }

    private String of(Throwable failure) {
        return ArchiveRunProblem.of(failure, true, files);
    }

    private static ArchiveFiles files(Path target, Path lobParentFolder) {
        return new ArchiveFiles(target, lobParentFolder != null, lobParentFolder, false, new FileMoves());
    }
}
