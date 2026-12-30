package ch.admin.bar.siard2.api.primary;

import ch.admin.bar.siard2.api.MetaData;
import ch.enterag.utils.zip.Zip64File;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ArchiveCloseTest {

    @TempDir
    Path dir;

    @Test
    void fileIsClosedWhenTheMetadataCannotBeWritten() throws IOException {
        Path file = dir.resolve("mydb.siard");
        ArchiveImpl archive = (ArchiveImpl) ArchiveImpl.newInstance();
        archive.create(file.toFile());
        archive.getMetaData().setDbName("mydb");
        archive.getMetaData().setDataOwner(null); //invalid (required field)
        archive.getMetaData().setDataOriginTimespan(MetaData.sPLACE_HOLDER);
        Zip64File zipFile = archive.getZipFile();

        assertThrows(IOException.class, archive::close);

        assertThrows(IOException.class, () -> zipFile.getDiskFile().getFilePointer(), "the file is still open");
        // Windows refuses this for an open file
        Files.delete(file);
        assertFalse(Files.exists(file));
    }

    @Test
    void discardClosesTheFileWithoutWriting() throws IOException {
        Path file = dir.resolve("mydb.siard");
        ArchiveImpl archive = (ArchiveImpl) ArchiveImpl.newInstance();
        archive.create(file.toFile());
        try (OutputStream entry = archive.createFileEntry("content/record0.bin")) {
            entry.write(new byte[1000]);
        }
        Zip64File zipFile = archive.getZipFile();
        long written = Files.size(file);

        archive.discard();

        assertEquals(written, Files.size(file));
        assertThrows(IOException.class, () -> zipFile.getDiskFile().getFilePointer(), "the file is still open");
        archive.discard(); // nothing is open any more
    }
}
