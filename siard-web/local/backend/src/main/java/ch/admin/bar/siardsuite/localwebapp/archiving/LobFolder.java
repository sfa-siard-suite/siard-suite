package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaColumn;
import ch.admin.bar.siard2.api.MetaSchema;
import ch.admin.bar.siard2.api.MetaTable;
import ch.admin.bar.siard2.api.MetaView;
import ch.admin.bar.siard2.api.export.ExportNames;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.sql.Types;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * The folder for the large objects of one archive (design D7), named after the archive file.
 *
 * @param nextToArchive whether it is next to the archive file, so that the archive names it by a relative path
 */
record LobFolder(Path path, boolean nextToArchive) {

    private static final String SUFFIX = "_lobs";
    // the types the desktop stores in a separate folder
    private static final Set<Integer> LARGE_OBJECT_TYPES =
            Set.of(Types.BLOB, Types.CLOB, Types.NCLOB, Types.BINARY, Types.VARBINARY);
    private static final Pattern NOT_ASCII = Pattern.compile("[^\\x00-\\x7F]+");

    /** @param parentFolder the folder in which it is created; null: next to the archive file */
    static LobFolder of(Path archiveFile, Path parentFolder) {
        String name = ArchiveFiles.baseName(archiveFile) + SUFFIX;
        return parentFolder == null
                ? new LobFolder(archiveFile.resolveSibling(name), true)
                : new LobFolder(parentFolder.resolve(name), false);
    }

    /** The folder until the archive is complete, for example {@code mydb_lobs.part}. */
    LobFolder incompleteLobFolder() {
        return new LobFolder(path.resolveSibling(path.getFileName() + ".part"), nextToArchive);
    }

    /** The folder as the archive names it: relative to the archive file, or as a {@code file:} URI. */
    URI uri() {
        String name = encoded(path.getFileName().toString()) + "/";
        if (nextToArchive) {
            return URI.create("../" + name);
        }
        String parent = path.getParent().toUri().toString();
        // on Windows, toUri leaves characters outside ASCII as they are, which Linux cannot read
        parent = NOT_ASCII.matcher(parent).replaceAll(match -> encoded(match.group()));
        return URI.create((parent.endsWith("/") ? parent : parent + "/") + name);
    }

    /** Whether the archive has a column whose values are stored in the folder. */
    static boolean isNeeded(Archive archive, boolean viewsAsTables) throws IOException {
        for (MetaSchema schema : archive.getMetaData().getMetaSchemas()) {
            for (MetaTable table : schema.getMetaTables()) {
                if (hasLargeObjects(table.getMetaColumns())) {
                    return true;
                }
            }
            if (viewsAsTables) {
                for (MetaView view : schema.getMetaViews()) {
                    if (hasLargeObjects(view.getMetaColumns())) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    /** Gives each column with large objects the subfolder {@code <schema>/<table>/<column>/}. */
    static void setSubfolders(Archive archive) throws IOException {
        List<MetaSchema> schemas = archive.getMetaData().getMetaSchemas();
        List<String> schemaNames = ExportNames.unique(schemas.stream().map(MetaSchema::getName).toList());
        for (int s = 0; s < schemas.size(); s++) {
            List<MetaTable> tables = schemas.get(s).getMetaTables();
            List<String> tableNames = ExportNames.unique(tables.stream().map(MetaTable::getName).toList());
            for (int t = 0; t < tables.size(); t++) {
                List<MetaColumn> columns = tables.get(t).getMetaColumns();
                List<String> columnNames = ExportNames.unique(columns.stream().map(MetaColumn::getName).toList());
                for (int c = 0; c < columns.size(); c++) {
                    if (isLargeObject(columns.get(c))) {
                        columns.get(c).setLobFolder(URI.create(encoded(schemaNames.get(s)) + "/"
                                + encoded(tableNames.get(t)) + "/" + encoded(columnNames.get(c)) + "/"));
                    }
                }
            }
        }
    }

    private static boolean hasLargeObjects(List<MetaColumn> columns) throws IOException {
        for (MetaColumn column : columns) {
            if (isLargeObject(column)) {
                return true;
            }
        }
        return false;
    }

    private static boolean isLargeObject(MetaColumn column) throws IOException {
        return LARGE_OBJECT_TYPES.contains(column.getPreType());
    }

    /** One path segment of a URI: everything but letters, digits and {@code - . _ ~} is percent-encoded. */
    private static String encoded(String name) {
        StringBuilder encoded = new StringBuilder();
        for (byte b : name.getBytes(StandardCharsets.UTF_8)) {
            char c = (char) (b & 0xFF);
            if (c < 0x80 && (Character.isLetterOrDigit(c) || "-._~".indexOf(c) >= 0)) {
                encoded.append(c);
            } else {
                encoded.append(String.format("%%%02X", (int) c));
            }
        }
        return encoded.toString();
    }
}
