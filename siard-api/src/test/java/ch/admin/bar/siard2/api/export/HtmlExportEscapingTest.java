package ch.admin.bar.siard2.api.export;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaColumn;
import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.MetaTable;
import ch.admin.bar.siard2.api.Schema;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.TableRecord;
import ch.admin.bar.siard2.api.TableRecordRetainer;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec archive-html-export, "Archive text is escaped". */
class HtmlExportEscapingTest {

    private static final String VALUE = "<script>alert(1)</script> & a < b";
    private static final String DESCRIPTION = "<img src=x onerror=alert(1)>";
    private static final String COLUMN = "<b>";

    @TempDir
    Path tmp;

    @Test
    void markupInAValue() throws IOException {
        Document page = exportMarkupTable();

        assertTrue(page.select("script").isEmpty());
        assertEquals(VALUE, page.select("td").get(1).text());
    }

    @Test
    void markupInMetadata() throws IOException {
        Document page = exportMarkupTable();

        assertTrue(page.select("img").isEmpty());
        assertTrue(page.select("b").isEmpty());
        assertEquals(DESCRIPTION, page.selectFirst("p").text());
        assertEquals(List.of(COLUMN, "V"), page.select("th").eachText());
    }

    private Document exportMarkupTable() throws IOException {
        Path siard = tmp.resolve("markup.siard");
        Archive created = ArchiveImpl.newInstance();
        created.create(siard.toFile());
        try {
            MetaData metaData = created.getMetaData();
            metaData.setDbName("markup");
            metaData.setDataOwner("test");
            metaData.setDataOriginTimespan("2026");
            Schema schema = created.createSchema("S");
            Table table = schema.createTable("T");
            table.getMetaTable().setDescription(DESCRIPTION);
            MetaColumn markupColumn = table.getMetaTable().createMetaColumn(COLUMN);
            markupColumn.setType("VARCHAR(100)");
            MetaColumn valueColumn = table.getMetaTable().createMetaColumn("V");
            valueColumn.setType("VARCHAR(100)");
            TableRecordRetainer retainer = table.createTableRecords();
            TableRecord tableRecord = retainer.create();
            tableRecord.getCell(0).setString("x");
            tableRecord.getCell(1).setString(VALUE);
            retainer.put(tableRecord);
            retainer.close();
        } finally {
            created.close();
        }

        Archive archive = ArchiveImpl.newInstance();
        archive.open(siard.toFile());
        try {
            MetaTable table = archive.getSchema("S").getTable("T").getMetaTable();
            Path file = tmp.resolve("T.html");
            try (OutputStream out = Files.newOutputStream(file)) {
                new HtmlExport(table).write(out, tmp.resolve("lobs").toFile());
            }
            return Jsoup.parse(file.toFile(), StandardCharsets.UTF_8.name());
        } finally {
            archive.close();
        }
    }
}
