package ch.admin.bar.siard2.api.export;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.Schema;
import ch.admin.bar.siard2.api.Table;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Exports selected tables of an archive as HTML pages with their LOBs to a folder (spec archive-html-export):
 * {@code <target>/<schema>/<table>.html} and the table's LOBs below {@code <target>/<schema>/<table>/}. Writes
 * nothing if a page or LOB folder exists already, and deletes what it wrote when it fails or is cancelled.
 */
public final class TableExport {

    /** A table, by the names of its schema and itself. */
    public record TableName(String schema, String table) {

        @Override
        public String toString() {
            return schema + "." + table;
        }
    }

    private record Planned(TableName name, Table table, Path page, Path lobFolder, String lobLink) {
    }

    private final Archive archive;
    private final List<TableName> tables;
    private final Path target;
    private final ExportListener listener;
    private final List<Path> created = new ArrayList<>();

    public TableExport(Archive archive, List<TableName> tables, Path target, ExportListener listener) {
        this.archive = archive;
        this.tables = List.copyOf(tables);
        this.target = target.toAbsolutePath().normalize();
        this.listener = listener;
    }

    /**
     * Checks the selection and the target without writing anything.
     *
     * @throws ExportException naming the unknown table, the target that is not a writable folder, or the page or
     *                         LOB folder that exists already
     */
    public void check() throws ExportException {
        plan();
    }

    /**
     * Runs the export.
     *
     * @throws ExportCancelledException if the listener cancelled it
     * @throws ExportException          if it failed; the message names the path
     */
    public void run() throws ExportException {
        List<Planned> plan = plan();
        try {
            for (Planned planned : plan) {
                export(planned);
                listener.tableDone(planned.name());
            }
        } catch (IOException | RuntimeException e) {
            List<Path> leftovers = deleteCreated();
            throw failure(e, leftovers);
        }
    }

    private List<Planned> plan() throws ExportException {
        if (!Files.isDirectory(target) || !Files.isWritable(target)) {
            throw new ExportException(target.toString(), "The folder " + target + " does not exist or cannot be written");
        }
        List<Planned> plan = new ArrayList<>();
        Map<String, Path> schemaFolders = schemaFolders();
        for (TableName name : tables) {
            Schema schema = archive.getSchema(name.schema());
            Table table = schema == null ? null : schema.getTable(name.table());
            if (table == null) {
                throw new ExportException(name.toString(), "The archive has no table " + name);
            }
            String tableFileName = tableFileNames(schema).get(name.table());
            Path page = schemaFolders.get(name.schema()).resolve(tableFileName + ".html");
            Path lobFolder = schemaFolders.get(name.schema()).resolve(tableFileName);
            for (Path path : List.of(page, lobFolder)) {
                if (!path.normalize().startsWith(target)) {
                    throw new ExportException(path.toString(), "The path " + path + " leaves the folder " + target);
                }
                if (Files.exists(path, LinkOption.NOFOLLOW_LINKS)) {
                    throw new ExportException(target.relativize(path).toString(),
                                              target.relativize(path) + " exists already in " + target);
                }
            }
            String lobLink = LobFileHandler.encodeSegment(tableFileName) + "/";
            plan.add(new Planned(name, table, page, lobFolder, lobLink));
        }
        return plan;
    }

    // names over the whole archive, so a table's file name does not depend on which other tables are selected
    private Map<String, Path> schemaFolders() {
        List<String> schemaNames = archive.getSchemas().stream().map(s -> s.getMetaSchema().getName()).toList();
        Map<String, Path> folders = new LinkedHashMap<>();
        fileNames(schemaNames).forEach((schemaName, fileName) -> folders.put(schemaName, target.resolve(fileName)));
        return folders;
    }

    private static Map<String, String> tableFileNames(Schema schema) {
        return fileNames(schema.getTables().stream().map(t -> t.getMetaTable().getName()).toList());
    }

    private static Map<String, String> fileNames(List<String> names) {
        List<String> fileNames = ExportNames.unique(names);
        Map<String, String> byName = new LinkedHashMap<>();
        for (int i = 0; i < names.size(); i++) {
            byName.put(names.get(i), fileNames.get(i));
        }
        return byName;
    }

    private void export(Planned planned) throws IOException {
        Path schemaFolder = planned.page().getParent();
        if (!Files.isDirectory(schemaFolder)) {
            Files.createDirectory(schemaFolder);
            created.add(schemaFolder);
        }
        String archivePrefix = "content/" + planned.table().getParentSchema().getMetaSchema().getFolder() + "/"
                + planned.table().getMetaTable().getFolder() + "/";
        LobFileHandler lobs = new LobFileHandler(planned.lobFolder(), planned.lobLink(), archivePrefix, false, created::add);
        try (Writer writer = Files.newBufferedWriter(planned.page(), StandardCharsets.UTF_8,
                                                     StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE)) {
            created.add(planned.page());
            new HtmlExport(planned.table().getMetaTable()).write(writer, lobs, rows -> {
                listener.rowsDone(planned.name(), rows);
                if (listener.cancelRequested()) {
                    throw new ExportCancelledException();
                }
            });
        }
    }

    // reverse order: files before the folders that hold them
    private List<Path> deleteCreated() {
        List<Path> leftovers = new ArrayList<>();
        for (int i = created.size() - 1; i >= 0; i--) {
            try {
                Files.deleteIfExists(created.get(i));
            } catch (IOException e) {
                leftovers.add(created.get(i));
            }
        }
        created.clear();
        return leftovers;
    }

    private ExportException failure(Exception e, List<Path> leftovers) {
        Throwable cause = e instanceof UncheckedIOException unchecked ? unchecked.getCause() : e;
        ExportException failure = cause instanceof ExportException export
                ? export
                : new ExportException(null, "The export failed: " + cause.getMessage(), cause);
        if (leftovers.isEmpty() || failure instanceof ExportCancelledException) {
            return failure;
        }
        return new ExportException(failure.getPath(), failure.getMessage() + " (could not delete " + leftovers + ")",
                                   failure);
    }
}
