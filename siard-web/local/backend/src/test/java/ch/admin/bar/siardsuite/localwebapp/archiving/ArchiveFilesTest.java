package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.TableRecord;
import ch.admin.bar.siard2.api.TableRecordRetainer;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siardsuite.localwebapp.preview.PreviewFixtures;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.net.URI;
import java.nio.file.DirectoryIteratorException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Iterator;
import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assumptions.abort;

/** Design D7: the names and the deletion of folders for large objects. */
class ArchiveFilesTest {

    @TempDir
    Path dir;

    @Test
    void linkInTheOldFolderIsNotFollowed() throws IOException {
        Path outside = Files.createDirectory(dir.resolve("outside"));
        Files.writeString(outside.resolve("keep.txt"), "keep");
        Path data = Files.createDirectory(dir.resolve("data"));
        Path old = Files.createDirectory(data.resolve("mydb_lobs"));
        link(old.resolve("link"), outside);

        replaceFolder(data);

        assertEquals(List.of("mydb.siard", "mydb_lobs"), names(data));
        assertEquals(List.of("public"), names(old));
        assertEquals("keep", Files.readString(outside.resolve("keep.txt")));
    }

    @Test
    void existingOldNameIsKept() throws IOException {
        Files.writeString(Files.createDirectory(dir.resolve("mydb_lobs")).resolve("old.bin"), "old");
        Files.writeString(Files.createDirectory(dir.resolve("mydb_lobs.old")).resolve("mine.txt"), "mine");

        replaceFolder(dir);

        assertEquals(List.of("mydb.siard", "mydb_lobs", "mydb_lobs.old"), names(dir));
        assertEquals("mine", Files.readString(dir.resolve("mydb_lobs.old/mine.txt")));
        assertEquals(List.of("public"), names(dir.resolve("mydb_lobs")));
    }

    @Test
    void newArchiveIsKeptWhenTheOldFolderCannotBeListed() throws IOException {
        Files.writeString(Files.createDirectory(dir.resolve("mydb_lobs")).resolve("old.bin"), "old");

        replaceFolder(dir, new FileMoves() {
            @Override
            public DirectoryStream<Path> list(Path folder) {
                return unreadable();
            }
        });

        assertEquals(List.of("mydb.siard", "mydb_lobs", "mydb_lobs.old"), names(dir));
        assertEquals(List.of("public"), names(dir.resolve("mydb_lobs")));
    }

    @Test
    void linkToAFolderIsNotAFolder() throws IOException {
        Path outside = Files.createDirectory(dir.resolve("outside"));
        Path link = dir.resolve("mydb_lobs");
        link(link, outside);
        assertFalse(ArchiveFiles.isFolder(link));
    }

    @Test
    void folderNames() {
        assertEquals("mydb_lobs", name("mydb.siard"));
        assertEquals("MyDb_lobs", name("MyDb.SIARD"));
        assertEquals("mydb.zip_lobs", name("mydb.zip"));
        assertEquals(URI.create("../a%20b%23c%25%C3%BC_lobs/"), LobFolder.of(dir.resolve("a b#c%ü.siard"), null).uri());
    }

    private String name(String file) {
        return LobFolder.of(dir.resolve(file), null).path().getFileName().toString();
    }

    /** Writes a complete archive with one large object in {@code folder}, replacing its {@code mydb_lobs}. */
    private static void replaceFolder(Path folder) throws IOException {
        replaceFolder(folder, new FileMoves());
    }

    private static void replaceFolder(Path folder, FileMoves moves) throws IOException {
        ArchiveFiles files = new ArchiveFiles(folder.resolve("mydb.siard"), true, null, true, moves);
        files.deleteLeftovers();
        Archive archive = ArchiveImpl.newInstance();
        archive.create(files.incompleteSiardFile().toFile());
        PreviewFixtures.createStructure(archive, "photos");
        files.useIncompleteLobFolder(archive);
        Table table = archive.getSchema("public").getTable("photos");
        TableRecordRetainer records = table.createTableRecords();
        TableRecord record = records.create();
        record.getCell(0).setBytes(new byte[10_000]);
        records.put(record);
        records.close();
        files.useTargetLobFolder(archive);
        archive.close();
        files.complete();
    }

    /** A folder whose listing fails while it is read, as on a network drive that is lost. */
    private static DirectoryStream<Path> unreadable() {
        return new DirectoryStream<>() {
            @Override
            public Iterator<Path> iterator() {
                throw new DirectoryIteratorException(new IOException("network drive lost"));
            }

            @Override
            public void close() {
                // nothing opened
            }
        };
    }

    private static void link(Path link, Path to) {
        try {
            Files.createSymbolicLink(link, to);
        } catch (IOException | UnsupportedOperationException e) {
            abort("links cannot be created here, for example on Windows without the permission");
        }
    }

    private static List<String> names(Path folder) throws IOException {
        try (Stream<Path> files = Files.list(folder)) {
            return files.map(file -> file.getFileName().toString()).sorted().toList();
        }
    }
}
