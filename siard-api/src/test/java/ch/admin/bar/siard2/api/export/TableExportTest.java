package ch.admin.bar.siard2.api.export;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaColumn;
import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.MetaType;
import ch.admin.bar.siard2.api.Schema;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.TableRecord;
import ch.admin.bar.siard2.api.TableRecordRetainer;
import ch.admin.bar.siard2.api.export.TableExport.TableName;
import ch.admin.bar.siard2.api.export.TestArchives.TableSpec;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import java.util.zip.ZipFile;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeFalse;

/** Spec archive-html-export: layout, LOBs, no overwriting, progress and cancelling. */
class TableExportTest {

    private static final Path SAMPLE = Path.of("src/test/resources/testfiles/sample.siard");
    private static final Path SQL2008 = Path.of("src/test/resources/testfiles/sql2008.siard");
    private static final TableName TSIMPLE = new TableName("SampleSchema", "TSIMPLE");

    @TempDir
    Path tmp;

    // --- Export folder layout

    @Test
    void oneTableOfSample() throws IOException {
        Path target = folder("target");

        export(SAMPLE, target, TSIMPLE);

        assertEquals(List.of("SampleSchema"), names(target));
        try (Stream<Path> files = Files.walk(target)) {
            files.filter(Files::isRegularFile)
                 .map(target::relativize)
                 .forEach(file -> assertTrue(file.equals(Path.of("SampleSchema", "TSIMPLE.html"))
                                                     || file.startsWith(Path.of("SampleSchema", "TSIMPLE")), file.toString()));
        }
    }

    @Test
    void sameTableNameInTwoSchemas() throws IOException {
        Path siard = TestArchives.create(tmp.resolve("two.siard"),
                                         new TableSpec("A", "customer", 1, false), new TableSpec("B", "customer", 2, false));
        Path onlyA = folder("onlyA");
        export(siard, onlyA, new TableName("A", "customer"));
        assertEquals(List.of("A"), names(onlyA));
        assertTrue(Files.exists(onlyA.resolve("A/customer.html")));

        Path both = folder("both");
        export(siard, both, new TableName("A", "customer"), new TableName("B", "customer"));
        assertEquals(1, page(both.resolve("A/customer.html")).select("tr:has(td)").size());
        assertEquals(2, page(both.resolve("B/customer.html")).select("tr:has(td)").size());
    }

    @Test
    void unknownTableIsRejected() throws IOException {
        Path target = folder("target");

        ExportException e = assertThrows(ExportException.class,
                                         () -> export(SAMPLE, target, TSIMPLE, new TableName("SampleSchema", "NOPE")));

        assertTrue(e.getMessage().contains("SampleSchema.NOPE"), e.getMessage());
        assertEquals(List.of(), names(target));
    }

    // --- File names valid on every platform

    @Test
    void forbiddenAndClashingNames() throws IOException {
        Path siard = TestArchives.create(tmp.resolve("names.siard"),
                                         new TableSpec("S", "a:b?", 1, false), new TableSpec("S", "CON", 1, false),
                                         new TableSpec("S", "x/y", 1, false), new TableSpec("S", "x_y", 1, false),
                                         new TableSpec("S", "Customer", 1, false), new TableSpec("S", "CUSTOMER", 1, false));
        Path target = folder("target");

        export(siard, target, new TableName("S", "a:b?"), new TableName("S", "CON"), new TableName("S", "x/y"),
               new TableName("S", "x_y"), new TableName("S", "Customer"), new TableName("S", "CUSTOMER"));

        assertEquals(List.of("CON_.html", "CUSTOMER_2.html", "Customer.html", "a_b_.html", "x_y.html", "x_y_2.html"),
                     names(target.resolve("S")));
        assertEquals("a:b?", page(target.resolve("S/a_b_.html")).selectFirst("h1").text());
        assertEquals("x_y row 0", page(target.resolve("S/x_y_2.html")).select("td").first().text());
    }

    @Test
    void nameCannotLeaveTheTarget() throws IOException {
        Path siard = TestArchives.create(tmp.resolve("evil.siard"), new TableSpec("..", "../../evil", 1, false));
        Path target = folder("target");

        export(siard, target, new TableName("..", "../../evil"));

        try (Stream<Path> files = Files.walk(tmp)) {
            files.filter(Files::isRegularFile)
                 .filter(file -> file.toString().endsWith(".html"))
                 .forEach(file -> assertTrue(file.startsWith(target), file.toString()));
        }
        assertTrue(Files.exists(target.resolve("__/.._.._evil.html")));
    }

    // --- Large objects inside the archive

    @Test
    void binaryAndTextLobsOfSample() throws IOException {
        Path target = folder("target");

        export(SAMPLE, target, TSIMPLE);

        Path pageFile = target.resolve("SampleSchema/TSIMPLE.html");
        List<Element> links = page(pageFile).select("td a");
        assertFalse(links.isEmpty());
        try (ZipFile zip = new ZipFile(SAMPLE.toFile())) {
            for (Element link : links) {
                String href = link.attr("href");
                assertTrue(href.startsWith("TSIMPLE/"), href);
                Path file = pageFile.getParent().resolve(href);
                assertTrue(Files.isRegularFile(file), href);
                String entry = "content/schema0/table0/" + href.substring("TSIMPLE/".length());
                try (InputStream in = zip.getInputStream(zip.getEntry(entry))) {
                    byte[] archived = in.readAllBytes();
                    if (href.endsWith(".bin")) {
                        assertArrayEquals(archived, Files.readAllBytes(file), href);
                    } else {
                        assertEquals(new String(archived, StandardCharsets.UTF_8), Files.readString(file), href);
                    }
                }
            }
        }
    }

    @Test
    void lobPathLeavingItsFolder() throws IOException {
        Path siard = lobArchive("evil.siard", "../../../../evil.bin");
        Path target = folder("target");

        ExportException e = assertThrows(ExportException.class, () -> export(siard, target, new TableName("S", "T")));

        assertTrue(e.getMessage().contains("content/schema0/table0/../../../../evil.bin"), e.getMessage());
        assertFalse(Files.exists(tmp.resolve("evil.bin")));
        assertEquals(List.of(), names(target));
    }

    @Test
    void lobInUserDefinedTypeAfterAnEmptyAttribute() throws IOException {
        byte[] photo = new byte[5000];
        photo[0] = 1;
        Path siard = udtArchive(photo);
        Path target = folder("target");

        export(siard, target, new TableName("S", "T"));

        Path pageFile = target.resolve("S/T.html");
        Element cell = page(pageFile).selectFirst("td");
        assertEquals(List.of("NICKNAME", "PHOTO", "CITY"), cell.select("dt").eachText());
        assertEquals("", cell.select("dd").get(0).text());
        assertEquals("Bern", cell.select("dd").get(2).text());
        assertEquals(1, cell.select("a").size());
        assertArrayEquals(photo, Files.readAllBytes(pageFile.getParent().resolve(cell.selectFirst("a").attr("href"))));
    }

    // --- Large objects outside the archive

    @Test
    void externalLobsOfSql2008() throws IOException {
        // alone in its folder, so its external LOB folder ../lobs/ does not exist
        Path siard = Files.copy(SQL2008, folder("alone").resolve("sql2008.siard"));
        Path target = folder("target");

        export(siard, target, new TableName("TESTSCHEMA", "TESTSIMPLETABLE"));

        Document page = page(target.resolve("TESTSCHEMA/TESTSIMPLETABLE.html"));
        int column = page.select("th").eachText().indexOf("CCLOB");
        for (Element row : page.select("tr:has(td)")) {
            Element cell = row.select("td").get(column);
            assertTrue(cell.select("a").isEmpty(), cell.html());
            assertFalse(cell.text().isBlank());
        }
    }

    @Test
    void dataLinkUrlIsNeverOpened() throws IOException {
        Path linked = Files.writeString(tmp.resolve("linked.bin"), "content outside the archive");
        Path siard = TestArchives.create(tmp.resolve("link.siard"), new TableSpec("S", "T", 1, true));
        // the archive's own table schema does not allow the attribute
        TestArchives.rewriteEntry(siard, "content/schema0/table0/table0.xsd",
                                  xsd -> xsd.replaceAll("(<xs:attribute name=\"file\"[^>]*/>)",
                                                        "$1<xs:attribute name=\"dlurlpathonly\" type=\"xs:anyURI\"/>"));
        // next to the stored file, which siard-api would ignore for the URL
        TestArchives.rewriteEntry(siard, "content/schema0/table0/table0.xml",
                                  xml -> xml.replaceFirst("file=\"", "dlurlpathonly=\"" + linked.toUri() + "\" file=\""));
        Path target = folder("target");

        export(siard, target, new TableName("S", "T"));

        Element cell = page(target.resolve("S/T.html")).select("td").get(1);
        assertTrue(cell.select("a").isEmpty(), cell.html());
        assertTrue(cell.text().startsWith("content/schema0/table0/"), cell.text());
        assertEquals(List.of("T.html"), names(target.resolve("S")));
    }

    // --- Existing files are never overwritten

    @Test
    void pageAlreadyExists() throws IOException {
        Path target = folder("target");
        Files.createDirectories(target.resolve("SampleSchema"));
        Files.writeString(target.resolve("SampleSchema/TSIMPLE.html"), "old");

        ExportException e = assertThrows(ExportException.class, () -> export(SAMPLE, target, TSIMPLE));

        assertTrue(e.getMessage().contains(Path.of("SampleSchema", "TSIMPLE.html").toString()), e.getMessage());
        assertEquals("old", Files.readString(target.resolve("SampleSchema/TSIMPLE.html")));
        assertEquals(List.of("TSIMPLE.html"), names(target.resolve("SampleSchema")));
    }

    @Test
    void lobFolderAlreadyExists() throws IOException {
        Path target = folder("target");
        Files.createDirectories(target.resolve("SampleSchema/TSIMPLE"));

        ExportException e = assertThrows(ExportException.class, () -> export(SAMPLE, target, TSIMPLE));

        assertTrue(e.getMessage().contains(Path.of("SampleSchema", "TSIMPLE").toString()), e.getMessage());
        assertEquals(List.of("TSIMPLE"), names(target.resolve("SampleSchema")));
    }

    @Test
    void unrelatedFilesStay() throws IOException {
        Path target = folder("target");
        Files.writeString(target.resolve("notes.txt"), "notes");
        Files.createDirectories(target.resolve("SampleSchema"));

        export(SAMPLE, target, TSIMPLE);

        assertEquals("notes", Files.readString(target.resolve("notes.txt")));
        assertTrue(Files.exists(target.resolve("SampleSchema/TSIMPLE.html")));
    }

    @Test
    void targetIsNotWritable() throws IOException {
        Path target = folder("target");
        assumeFalse(!target.toFile().setWritable(false) || Files.isWritable(target), "cannot make a folder read-only here");
        try {
            ExportException e = assertThrows(ExportException.class, () -> export(SAMPLE, target, TSIMPLE));

            assertTrue(e.getMessage().contains(target.toString()), e.getMessage());
            assertEquals(List.of(), names(target));
        } finally {
            target.toFile().setWritable(true);
        }
    }

    // --- Progress and cancelling

    @Test
    void progressOfTsimple() throws IOException {
        List<Long> rows = new ArrayList<>();
        List<TableName> done = new ArrayList<>();
        long[] expected = new long[1];
        Path target = folder("target");
        TestArchives.with(SAMPLE, archive -> {
            expected[0] = archive.getSchema("SampleSchema").getTable("TSIMPLE").getMetaTable().getRows();
            new TableExport(archive, List.of(TSIMPLE), target, new ExportListener() {
                @Override
                public void rowsDone(TableName table, long count) {
                    rows.add(count);
                }

                @Override
                public void tableDone(TableName table) {
                    done.add(table);
                }
            }).run();
        });

        assertEquals(expected[0], rows.size());
        for (int i = 0; i < rows.size(); i++) {
            assertEquals(i + 1, rows.get(i));
        }
        assertEquals(List.of(TSIMPLE), done);
    }

    @Test
    void cancelDeletesWhatWasWritten() throws IOException {
        Path siard = TestArchives.create(tmp.resolve("two.siard"),
                                         new TableSpec("S", "A", 2, true), new TableSpec("S", "B", 2, true));
        Path target = folder("target");
        Files.writeString(target.resolve("notes.txt"), "notes");
        List<TableName> done = new ArrayList<>();

        TestArchives.with(siard, archive -> {
            TableExport export = new TableExport(archive, List.of(new TableName("S", "A"), new TableName("S", "B")),
                                                 target, new ExportListener() {
                @Override
                public void tableDone(TableName table) {
                    done.add(table);
                }

                @Override
                public boolean cancelRequested() {
                    return !done.isEmpty();
                }
            });
            assertThrows(ExportCancelledException.class, export::run);
        });

        assertEquals(List.of(new TableName("S", "A")), done);
        assertEquals(List.of("notes.txt"), names(target));
    }

    @Test
    void failureCleansUp() throws IOException {
        Path siard = TestArchives.create(tmp.resolve("two.siard"),
                                         new TableSpec("S", "A", 1, true), new TableSpec("S", "B", 1, true));
        TestArchives.rewriteEntry(siard, "content/schema0/table1/table1.xml",
                                  xml -> xml.replaceFirst("file=\"[^\"]*\"", "file=\"content/schema0/table1/../../../../evil.bin\""));
        Path target = folder("target");

        assertThrows(ExportException.class,
                     () -> export(siard, target, new TableName("S", "A"), new TableName("S", "B")));

        assertEquals(List.of(), names(target));
    }

    /** An archive with one row, whose user-defined type has no nickname, {@code photo} as a LOB and a city. */
    private Path udtArchive(byte[] photo) throws IOException {
        Path siard = tmp.resolve("udt.siard");
        Archive archive = ArchiveImpl.newInstance();
        archive.create(siard.toFile());
        try {
            MetaData metaData = archive.getMetaData();
            metaData.setDbName("test");
            metaData.setDataOwner("test");
            metaData.setDataOriginTimespan("2026");
            Schema schema = archive.createSchema("S");
            MetaType person = schema.getMetaSchema().createMetaType("PERSON");
            person.setCategory("udt");
            person.createMetaAttribute("NICKNAME").setType("VARCHAR(100)");
            person.createMetaAttribute("PHOTO").setType("BLOB");
            person.createMetaAttribute("CITY").setType("VARCHAR(100)");
            Table table = schema.createTable("T");
            MetaColumn column = table.getMetaTable().createMetaColumn("P");
            column.setTypeSchema("S");
            column.setTypeName("PERSON");
            TableRecordRetainer retainer = table.createTableRecords();
            TableRecord tableRecord = retainer.create();
            tableRecord.getCell(0).getAttribute(1).setBytes(photo);
            tableRecord.getCell(0).getAttribute(2).setString("Bern");
            retainer.put(tableRecord);
            retainer.close();
        } finally {
            archive.close();
        }
        return siard;
    }

    private Path lobArchive(String name, String lobPath) throws IOException {
        Path siard = TestArchives.create(tmp.resolve(name), new TableSpec("S", "T", 1, true));
        TestArchives.rewriteEntry(siard, "content/schema0/table0/table0.xml",
                                  xml -> xml.replaceFirst("file=\"[^\"]*\"", "file=\"content/schema0/table0/" + lobPath + "\""));
        return siard;
    }

    private Path folder(String name) throws IOException {
        return Files.createDirectories(tmp.resolve(name));
    }

    private static void export(Path siard, Path target, TableName... tables) throws IOException {
        TestArchives.with(siard, archive -> new TableExport(archive, List.of(tables), target, ExportListener.NONE).run());
    }

    private static Document page(Path file) throws IOException {
        return Jsoup.parse(file.toFile(), StandardCharsets.UTF_8.name());
    }

    private static List<String> names(Path folder) throws IOException {
        try (Stream<Path> entries = Files.list(folder)) {
            return entries.map(path -> path.getFileName().toString()).sorted().toList();
        }
    }
}
