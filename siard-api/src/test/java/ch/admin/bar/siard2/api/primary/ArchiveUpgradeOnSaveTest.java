package ch.admin.bar.siard2.api.primary;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaTable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Collections;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

import static org.junit.jupiter.api.Assertions.*;

// saving metadata of a SIARD 2.1 archive upgrades it to a complete 2.2 archive
class ArchiveUpgradeOnSaveTest {

    private static final Path ARCHIVE_2_1 = Path.of("src/test/resources/testfiles/sql2008_2_1.siard");
    private static final String TABLE = "TESTSIMPLETABLE";

    @TempDir
    Path tempDir;

    @Test
    void savedSiard21ArchiveIsComplete22Archive() throws IOException {
        // given
        Path copy = tempDir.resolve("archive.siard");
        Files.copy(ARCHIVE_2_1, copy);
        Map<String, byte[]> contentBefore = entries(copy, "content/");

        // when
        Archive archive = ArchiveImpl.newInstance();
        archive.open(copy.toFile());
        metaTable(archive).setDescription("new description");
        archive.close();

        // then
        Map<String, byte[]> header = entries(copy, "header/");
        assertEquals(Set.of(
                "header/", "header/siardversion/", "header/siardversion/2.2/",
                "header/metadata.xml", "header/metadata.xsd", "header/table.xsd"), header.keySet());
        // the same schemas create() writes into a new archive
        assertArrayEquals(resource(Archive.sSIARD2_META_DATA_XSD_RESOURCE), header.get("header/metadata.xsd"));
        assertArrayEquals(resource(Archive.sSIARD2_GENERIC_TABLE_XSD_RESOURCE), header.get("header/table.xsd"));
        // table data are untouched
        Map<String, byte[]> contentAfter = entries(copy, "content/");
        assertEquals(contentBefore.keySet(), contentAfter.keySet());
        contentBefore.forEach((name, bytes) -> assertArrayEquals(bytes, contentAfter.get(name), name));

        Archive reopened = ArchiveImpl.newInstance();
        reopened.openReadOnly(copy.toFile());
        try {
            assertEquals(Archive.sMETA_DATA_VERSION, reopened.getMetaData().getVersion());
            assertEquals("new description", metaTable(reopened).getDescription());
        } finally {
            reopened.close();
        }
    }

    private static MetaTable metaTable(Archive archive) {
        return archive.getSchemas().get(0).getTable(TABLE).getMetaTable();
    }

    private static Map<String, byte[]> entries(Path zip, String prefix) throws IOException {
        Map<String, byte[]> result = new TreeMap<>();
        try (ZipFile zipFile = new ZipFile(zip.toFile())) {
            for (ZipEntry entry : Collections.list(zipFile.entries())) {
                if (entry.getName().startsWith(prefix)) {
                    try (InputStream in = zipFile.getInputStream(entry)) {
                        result.put(entry.getName(), in.readAllBytes());
                    }
                }
            }
        }
        return result;
    }

    private static byte[] resource(String name) throws IOException {
        try (InputStream in = Archive.class.getResourceAsStream(name)) {
            assertNotNull(in, name);
            return in.readAllBytes();
        }
    }
}
