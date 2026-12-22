package ch.admin.bar.siardsuite.service;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.TableRecord;
import ch.admin.bar.siard2.api.TableRecordRetainer;
import ch.admin.bar.siard2.api.export.ExportException;
import ch.admin.bar.siard2.api.export.TableExport.TableName;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Spec archive-html-export, "Desktop export": tables are chosen by schema and name. */
class TableExporterServiceTest {

    @TempDir
    Path tmp;

    @Test
    void exportsOnlyTheTableOfTheChosenSchema() throws IOException {
        Path siard = createArchive();
        Path target = Files.createDirectory(tmp.resolve("target"));

        export(siard, target, List.of(new TableName("A", "customer")));

        try (Stream<Path> files = Files.walk(target)) {
            assertThat(files.filter(Files::isRegularFile).map(target::relativize))
                    .containsExactly(Path.of("A", "customer.html"));
        }
    }

    @Test
    void existingPageStopsTheExport() throws IOException {
        Path siard = createArchive();
        Path target = Files.createDirectory(tmp.resolve("target"));
        Files.createDirectory(target.resolve("A"));
        Files.writeString(target.resolve("A/customer.html"), "old");

        assertThatThrownBy(() -> export(siard, target, List.of(new TableName("A", "customer"))))
                .isInstanceOf(ExportException.class)
                .hasMessageContaining(Path.of("A", "customer.html").toString());
        assertThat(target.resolve("A/customer.html")).hasContent("old");
    }

    private static void export(Path siard, Path target, List<TableName> tables) throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.open(siard.toFile());
        try {
            TableExporterService.builder()
                                .archive(archive)
                                .tables(tables)
                                .exportDir(target.toFile())
                                .build()
                                .export();
        } finally {
            archive.close();
        }
    }

    private Path createArchive() throws IOException {
        Path siard = tmp.resolve("two.siard");
        Archive archive = ArchiveImpl.newInstance();
        archive.create(siard.toFile());
        try {
            MetaData metaData = archive.getMetaData();
            metaData.setDbName("test");
            metaData.setDataOwner("test");
            metaData.setDataOriginTimespan("2026");
            for (String schema : List.of("A", "B")) {
                Table table = archive.createSchema(schema).createTable("customer");
                table.getMetaTable().createMetaColumn("V").setType("VARCHAR(10)");
                TableRecordRetainer retainer = table.createTableRecords();
                TableRecord tableRecord = retainer.create();
                tableRecord.getCell(0).setString(schema);
                retainer.put(tableRecord);
                retainer.close();
            }
        } finally {
            archive.close();
        }
        return siard;
    }
}
