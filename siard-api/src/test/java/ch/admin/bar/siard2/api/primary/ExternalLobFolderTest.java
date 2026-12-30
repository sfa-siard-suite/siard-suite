package ch.admin.bar.siard2.api.primary;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.MetaColumn;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.TableRecord;
import ch.admin.bar.siard2.api.TableRecordDispenser;
import ch.admin.bar.siard2.api.TableRecordRetainer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;

/** Large objects in a folder next to the archive file. */
class ExternalLobFolderTest {

    @TempDir
    Path dir;

    @Test
    void folderIsRenamedAfterTheLastRecord() throws IOException {
        Path file = dir.resolve("mydb.siard");
        byte[] photo = photo();
        Archive archive = archiveWithPhoto(file, "../mydb_lobs.part/", photo);
        archive.getMetaData().setLobFolder(URI.create("../mydb_lobs/"));
        archive.close();
        Files.move(dir.resolve("mydb_lobs.part"), dir.resolve("mydb_lobs"));

        assertPhoto(photo, file, "../mydb_lobs/");
    }

    @Test
    void folderIsRenamedAfterClosing() throws IOException {
        Path file = dir.resolve("mydb.siard");
        byte[] photo = photo();
        archiveWithPhoto(file, "../mydb_lobs/", photo).close();
        Archive archive = ArchiveImpl.newInstance();
        archive.open(file.toFile());
        archive.getMetaData().setLobFolder(URI.create("../mydb_2_lobs/"));
        archive.close();
        Files.move(dir.resolve("mydb_lobs"), dir.resolve("mydb_2_lobs"));

        assertPhoto(photo, file, "../mydb_2_lobs/");
    }

    @Test
    void encodedCharactersInARelativeFolder() throws IOException {
        Path file = dir.resolve("My Archive.siard");
        byte[] photo = photo();
        archiveWithPhoto(file, "../My%20Z%C3%BCrich%20100%25_lobs/", photo).close();

        assertArrayEquals(photo, Files.readAllBytes(dir.resolve("My Zürich 100%_lobs/public/photo/record0.bin")));
        assertPhoto(photo, file, "../My%20Z%C3%BCrich%20100%25_lobs/");
    }

    private static byte[] photo() {
        byte[] photo = new byte[10_000];
        Arrays.fill(photo, (byte) 7);
        return photo;
    }

    private static Archive archiveWithPhoto(Path file, String lobFolder, byte[] photo) throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.create(file.toFile());
        archive.getMetaData().setDbName("shop");
        archive.getMetaData().setDataOwner(MetaData.sPLACE_HOLDER);
        archive.getMetaData().setDataOriginTimespan(MetaData.sPLACE_HOLDER);
        Table table = archive.createSchema("public").createTable("customer");
        MetaColumn column = table.getMetaTable().createMetaColumn("photo");
        column.setType("BLOB");
        archive.getMetaData().setLobFolder(URI.create(lobFolder));
        column.setLobFolder(URI.create("public/photo/"));
        TableRecordRetainer records = table.createTableRecords();
        TableRecord record = records.create();
        record.getCell(0).setBytes(photo);
        records.put(record);
        records.close();
        return archive;
    }

    private static void assertPhoto(byte[] expected, Path file, String lobFolder) throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.openReadOnly(file.toFile());
        try {
            assertEquals(URI.create(lobFolder), archive.getMetaData().getLobFolder());
            TableRecordDispenser records = archive.getSchema("public").getTable("customer").openTableRecords();
            assertArrayEquals(expected, records.get().getCell(0).getBytes());
            records.close();
        } finally {
            archive.close();
        }
    }
}
