package ch.admin.bar.siard2.api.export;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaColumn;
import ch.admin.bar.siard2.api.MetaTable;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.select.Elements;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec archive-html-export, "Table page content". */
class HtmlExportPageTest {

    private static final File SAMPLE = new File("src/test/resources/testfiles/sample.siard");
    private static final File SFDBAW = new File("src/test/resources/testfiles/sfdbaw.siard");

    @TempDir
    Path tmp;

    @Test
    void rowsAndColumnsOfTsimple() throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.open(SAMPLE);
        try {
            MetaTable table = archive.getSchema("SampleSchema").getTable("TSIMPLE").getMetaTable();

            Document page = export(table);

            assertEquals("TSIMPLE", page.title());
            assertEquals("TSIMPLE", page.selectFirst("h1").text());
            List<String> columns = table.getMetaColumns().stream().map(MetaColumn::getName).toList();
            assertEquals(columns, page.select("tr").first().select("th").eachText());
            Elements dataRows = page.select("tr:has(td)");
            assertEquals(table.getRows(), dataRows.size());
            int booleanColumn = columns.indexOf("CBOOLEAN");
            for (Element row : dataRows) {
                String value = row.select("td").get(booleanColumn).text();
                assertTrue(List.of("true", "false", "").contains(value), value);
            }
        } finally {
            archive.close();
        }
    }

    @Test
    void emptyTable() throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.open(SFDBAW);
        try {
            MetaTable table = archive.getSchema("dbo").getTable("ErrorLog").getMetaTable();

            Document page = export(table);

            assertEquals(0, table.getRows());
            assertEquals(table.getMetaColumns().size(), page.select("th").size());
            assertEquals(0, page.select("td").size());
        } finally {
            archive.close();
        }
    }

    private Document export(MetaTable table) throws IOException {
        Path file = tmp.resolve(table.getName() + ".html");
        try (OutputStream out = Files.newOutputStream(file)) {
            new HtmlExport(table).write(out, tmp.resolve("lobs").toFile());
        }
        return Jsoup.parse(file.toFile(), StandardCharsets.UTF_8.name());
    }
}
