package ch.admin.bar.siard2.api.export;


import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.Schema;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Locale;
import java.util.TimeZone;

import static org.junit.jupiter.api.Assertions.assertEquals;

@DisplayName("Test Html Export of Tables")
public class HtmlExportTest {

    private static final File SFDBOE_SIARD = new File("src/test/resources/testfiles/sfdboe.siard");
    private static final File DATALINK_SIARD = new File("src/test/resources/testfiles/sample-datalink-2-2.siard");

    private static Locale defaultLocale;
    private static TimeZone defaultTimeZone;

    // dates and times are written in the default locale's short format and time zone; the expected files
    // use en_US and Europe/Zurich, while Windows hands Java the runner's own regional format and ignores TZ
    @BeforeAll
    static void useExpectedLocaleAndTimeZone() {
        defaultLocale = Locale.getDefault();
        defaultTimeZone = TimeZone.getDefault();
        Locale.setDefault(Locale.US);
        TimeZone.setDefault(TimeZone.getTimeZone("Europe/Zurich"));
    }

    @AfterAll
    static void restoreLocaleAndTimeZone() {
        Locale.setDefault(defaultLocale);
        TimeZone.setDefault(defaultTimeZone);
    }

    @Test
    @DisplayName("Export a table as HTML")
    public void exportAsHtml() throws IOException {
        // given
        Archive archive = ArchiveImpl.newInstance();
        archive.open(SFDBOE_SIARD);
        Schema schema = archive.getSchema("OE");
        File fileTable = new File("src/test/resources/tmp/CUSTOMERS.html");
        FileOutputStream fosTable = new FileOutputStream(fileTable);

        // when
        schema.getTable("CUSTOMERS")
              .exportAsHtml(fosTable, new File("src/test/resources/tmp/lobs"));
        fosTable.close();
        archive.close();

        // then
        String generatedHtml = Files.readString(fileTable.toPath(), StandardCharsets.UTF_8);
        String expectedHtml = Files.readString(Paths.get("src/test/resources/export/CUSTOMERS.html"), StandardCharsets.UTF_8);

        // Normalize line endings for cross-platform compatibility
        String normalizedGenerated = generatedHtml.replaceAll("\\r\\n?", "\n")
                                                  .replaceAll("[\\u00a0\\u202f]", " ")
                                                  .trim()
                                                  .toLowerCase();
        String normalizedExpected = expectedHtml.replaceAll("\\r\\n?", "\n")
                                                .replaceAll("[\\u00a0\\u202f]", " ")
                                                .trim()
                                                .toLowerCase();

        assertEquals(normalizedExpected, normalizedGenerated, "Generated HTML should match expected content");
    }

    @Test
    @DisplayName("Export TSIMPLE Table to HTML from sample-datalink-2-2.siard")
    public void exportAsHtmlWithDatalink_TSIMPLE() throws IOException {
        // given
        Archive archive = ArchiveImpl.newInstance();
        archive.open(DATALINK_SIARD);
        Schema schema = archive.getSchema("SampleSchema");
        File fileTable = new File("src/test/resources/tmp/TSIMPLE.html");
        FileOutputStream fosTable = new FileOutputStream(fileTable);

        // when
        schema.getTable("TSIMPLE")
              .exportAsHtml(fosTable, new File("src/test/resources/tmp/lobs"));
        fosTable.close();
        archive.close();

        // then
        String generatedHtml = Files.readString(fileTable.toPath(), StandardCharsets.UTF_8);
        String expectedHtml = Files.readString(Paths.get("src/test/resources/export/TSIMPLE.html"), StandardCharsets.UTF_8);

        // Normalize line endings and non-breaking spaces for cross-platform / cross-Java-version compatibility
        String normalizedGenerated = generatedHtml.replaceAll("\\r\\n?", "\n")
                                                    .replaceAll("[\\u00a0\\u202f]", " ");
        String normalizedExpected = expectedHtml.replaceAll("\\r\\n?", "\n")
                                                  .replaceAll("[\\u00a0\\u202f]", " ");

        assertEquals(normalizedExpected, normalizedGenerated, "Generated HTML should match expected content");
    }

    @Test
    @DisplayName("Export TCOMPLEX Table to HTML from sample-datalink-2-2.siard")
    public void exportAsHtmlWithDatalink_TCOMPLEX() throws IOException {
        // given
        Archive archive = ArchiveImpl.newInstance();
        archive.open(DATALINK_SIARD);
        Schema schema = archive.getSchema("SampleSchema");
        File fileTable = new File("src/test/resources/tmp/TCOMPLEX.html");
        FileOutputStream fosTable = new FileOutputStream(fileTable);

        // when
        schema.getTable("TCOMPLEX")
              .exportAsHtml(fosTable, new File("src/test/resources/tmp/lobs"));
        fosTable.close();
        archive.close();

        // then
        String generatedHtml = Files.readString(fileTable.toPath(), StandardCharsets.UTF_8);
        String expectedHtml = Files.readString(Paths.get("src/test/resources/export/TCOMPLEX.html"), StandardCharsets.UTF_8);

        // Normalize line endings and non-breaking spaces for cross-platform / cross-Java-version compatibility
        String normalizedGenerated = generatedHtml.replaceAll("\\r\\n?", "\n")
                                                    .replaceAll("[\\u00a0\\u202f]", " ");
        String normalizedExpected = expectedHtml.replaceAll("\\r\\n?", "\n")
                                                  .replaceAll("[\\u00a0\\u202f]", " ");

        assertEquals(normalizedExpected, normalizedGenerated, "Generated HTML should match expected content");
    }

}