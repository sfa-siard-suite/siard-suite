package ch.admin.bar.siard2.api.export;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.TableRecord;
import ch.admin.bar.siard2.api.TableRecordRetainer;
import ch.admin.bar.siard2.api.export.TableExport.TableName;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.BufferedReader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec archive-html-export, "Table larger than the memory". Runs in the task {@code largeTableTest} with a 64 MB heap.
 */
@Tag("large-table")
class LargeTableExportTest {

    // below the archive's inline size of 4000, so the values stay in the table instead of becoming LOBs
    private static final String VALUE = "x".repeat(3900);

    @TempDir
    Path tmp;

    @Test
    void tableLargerThanTheMemory() throws IOException {
        long pageSize = 3 * Runtime.getRuntime().maxMemory();
        long rows = pageSize / VALUE.length() + 1;
        Path siard = createArchive(rows);
        Path target = Files.createDirectory(tmp.resolve("target"));

        TestArchives.with(siard, archive -> new TableExport(archive, List.of(new TableName("S", "T")), target,
                                                            ExportListener.NONE).run());

        Path page = target.resolve("S/T.html");
        assertTrue(Files.size(page) >= pageSize, Files.size(page) + " < " + pageSize);
        long rowStarts = 0;
        try (BufferedReader reader = Files.newBufferedReader(page, StandardCharsets.UTF_8)) {
            for (String line = reader.readLine(); line != null; line = reader.readLine()) {
                if (line.equals("<tr>")) {
                    rowStarts++;
                }
            }
        }
        assertEquals(rows + 1, rowStarts, "header row and one row per record");
    }

    private Path createArchive(long rows) throws IOException {
        Path siard = tmp.resolve("large.siard");
        Archive archive = ArchiveImpl.newInstance();
        archive.create(siard.toFile());
        try {
            MetaData metaData = archive.getMetaData();
            metaData.setDbName("large");
            metaData.setDataOwner("test");
            metaData.setDataOriginTimespan("2026");
            Table table = archive.createSchema("S").createTable("T");
            table.getMetaTable().createMetaColumn("V").setType("VARCHAR(4000)");
            TableRecordRetainer retainer = table.createTableRecords();
            for (long row = 0; row < rows; row++) {
                TableRecord tableRecord = retainer.create();
                tableRecord.getCell(0).setString(VALUE);
                retainer.put(tableRecord);
            }
            retainer.close();
        } finally {
            archive.close();
        }
        return siard;
    }
}
