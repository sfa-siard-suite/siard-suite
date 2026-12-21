package ch.admin.bar.siard2.api.export;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.Schema;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.TableRecord;
import ch.admin.bar.siard2.api.TableRecordRetainer;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.UnaryOperator;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipOutputStream;

/** Builds small archives for the export tests. */
final class TestArchives {

    /** A table to create: its name, its rows of one {@code VARCHAR} column {@code V}, and whether it has a BLOB. */
    record TableSpec(String schema, String table, int rows, boolean blob) {
    }

    private TestArchives() {
    }

    /** Creates an archive with the tables in their order; a BLOB column {@code B} holds a 5000 byte LOB per row. */
    static Path create(Path file, TableSpec... specs) throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.create(file.toFile());
        try {
            MetaData metaData = archive.getMetaData();
            metaData.setDbName("test");
            metaData.setDataOwner("test");
            metaData.setDataOriginTimespan("2026");
            Map<String, Schema> schemas = new LinkedHashMap<>();
            for (TableSpec spec : specs) {
                Schema schema = archive.getSchema(spec.schema());
                if (schema == null) {
                    schema = archive.createSchema(spec.schema());
                }
                schemas.put(spec.schema(), schema);
                Table table = schema.createTable(spec.table());
                table.getMetaTable().createMetaColumn("V").setType("VARCHAR(100)");
                if (spec.blob()) {
                    table.getMetaTable().createMetaColumn("B").setType("BLOB");
                }
                TableRecordRetainer retainer = table.createTableRecords();
                for (int row = 0; row < spec.rows(); row++) {
                    TableRecord tableRecord = retainer.create();
                    tableRecord.getCell(0).setString(spec.table() + " row " + row);
                    if (spec.blob()) {
                        byte[] bytes = new byte[5000];
                        bytes[0] = (byte) row;
                        tableRecord.getCell(1).setBytes(bytes);
                    }
                    retainer.put(tableRecord);
                }
                retainer.close();
            }
        } finally {
            archive.close();
        }
        return file;
    }

    /** Rewrites the entry {@code name} of the archive {@code file} with {@code change} applied to its text. */
    static void rewriteEntry(Path file, String name, UnaryOperator<String> change) throws IOException {
        Path copy = file.resolveSibling(file.getFileName() + ".tmp");
        try (ZipFile zip = new ZipFile(file.toFile());
             OutputStream out = Files.newOutputStream(copy);
             ZipOutputStream zipOut = new ZipOutputStream(out)) {
            Enumeration<? extends ZipEntry> entries = zip.entries();
            while (entries.hasMoreElements()) {
                ZipEntry entry = entries.nextElement();
                zipOut.putNextEntry(new ZipEntry(entry.getName()));
                try (InputStream in = zip.getInputStream(entry)) {
                    if (entry.getName().equals(name)) {
                        String text = new String(in.readAllBytes(), StandardCharsets.UTF_8);
                        zipOut.write(change.apply(text).getBytes(StandardCharsets.UTF_8));
                    } else {
                        in.transferTo(zipOut);
                    }
                }
                zipOut.closeEntry();
            }
        }
        Files.move(copy, file, java.nio.file.StandardCopyOption.REPLACE_EXISTING);
    }

    interface ArchiveAction {
        void run(Archive archive) throws IOException;
    }

    /** Opens the archive, runs {@code action} and closes the archive again, also when the action fails. */
    static void with(Path file, ArchiveAction action) throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.open(file.toFile());
        try {
            action.run(archive);
        } finally {
            archive.close();
        }
    }
}
