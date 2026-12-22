package ch.admin.bar.siard2.api.export;

import ch.admin.bar.siard2.api.MetaValue;
import ch.admin.bar.siard2.api.Value;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.Reader;
import java.io.Writer;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.OpenOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.sql.Types;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/**
 * Copies the LOBs stored inside the archive into a table's LOB folder and gives the link to them (design D4).
 * LOBs stored outside the archive are neither read nor linked.
 */
class LobFileHandler {

    private final Path lobFolder;
    private final String linkPrefix;
    private final String archivePrefix;
    private final boolean overwrite;
    private final Consumer<Path> created;

    /**
     * For {@code Table.exportAsHtml}: LOBs go to {@code lobFolder} at their path in the archive, existing files are
     * overwritten.
     *
     * @param lobFolder the folder for the LOB files, or null to only link the file names
     */
    LobFileHandler(File lobFolder) {
        this(lobFolder == null ? null : lobFolder.toPath(), "", "", true, path -> {
        });
    }

    /**
     * @param lobFolder     the table's LOB folder
     * @param linkPrefix    the LOB folder relative to the page, ending with {@code /}
     * @param archivePrefix the table's folder in the archive, removed from the LOB paths
     * @param overwrite     whether existing files may be replaced
     * @param created       is told every file and folder this handler creates, in order
     */
    LobFileHandler(Path lobFolder, String linkPrefix, String archivePrefix, boolean overwrite, Consumer<Path> created) {
        this.lobFolder = lobFolder == null ? null : lobFolder.toAbsolutePath().normalize();
        this.linkPrefix = linkPrefix;
        this.archivePrefix = archivePrefix;
        this.overwrite = overwrite;
        this.created = created;
    }

    /**
     * Copies an internal LOB and returns the link to it.
     *
     * @param value    the LOB value
     * @param fileName the LOB's path in the archive
     * @return the link, or null for a LOB stored outside the archive, which is shown by its name only
     * @throws ExportException if the LOB's path leaves the LOB folder
     */
    String processLobFile(Value value, String fileName) throws IOException {
        MetaValue metaValue = value.getMetaValue();
        // a data link URL is opened before a file stored next to it, so it is checked before anything is read
        if (metaValue.getAbsoluteLobFolder() != null || value.getDataLinkUrl() != null) {
            return null;
        }
        String relative = fileName.startsWith(archivePrefix) ? fileName.substring(archivePrefix.length()) : fileName;
        if (lobFolder == null) {
            return relative;
        }
        Path target;
        try {
            target = lobFolder.resolve(relative).normalize();
        } catch (InvalidPathException e) {
            throw new ExportException(fileName, "The LOB path " + fileName + " is not a valid path");
        }
        if (!target.startsWith(lobFolder) || target.equals(lobFolder)) {
            throw new ExportException(fileName, "The LOB path " + fileName + " leaves the table's LOB folder");
        }
        createFolders(target.getParent());
        if (isBinaryType(metaValue.getPreType())) {
            copyBinaryLob(value, target);
        } else {
            copyTextLob(value, target);
        }
        return linkPrefix + encode(lobFolder.relativize(target));
    }

    private void createFolders(Path folder) throws IOException {
        List<Path> missing = new ArrayList<>();
        for (Path path = folder; !Files.isDirectory(path); path = path.getParent()) {
            missing.add(0, path);
        }
        for (Path path : missing) {
            Files.createDirectory(path);
            created.accept(path);
        }
    }

    private static String encode(Path relative) {
        List<String> segments = new ArrayList<>();
        for (Path segment : relative) {
            segments.add(encodeSegment(segment.toString()));
        }
        return String.join("/", segments);
    }

    /** One path segment for a relative link. */
    static String encodeSegment(String segment) {
        return URLEncoder.encode(segment, StandardCharsets.UTF_8).replace("+", "%20");
    }

    private boolean isBinaryType(int sqlType) {
        return sqlType == Types.BINARY ||
                sqlType == Types.VARBINARY ||
                sqlType == Types.BLOB ||
                sqlType == Types.DATALINK;
    }

    private void copyBinaryLob(Value value, Path target) throws IOException {
        try (InputStream inputStream = value.getInputStream()) {
            if (inputStream != null) {
                try (OutputStream outputStream = Files.newOutputStream(target, openOptions())) {
                    created.accept(target);
                    inputStream.transferTo(outputStream);
                }
            }
        }
    }

    private void copyTextLob(Value value, Path target) throws IOException {
        try (Reader reader = value.getReader()) {
            if (reader != null) {
                try (Writer writer = Files.newBufferedWriter(target, StandardCharsets.UTF_8, openOptions())) {
                    created.accept(target);
                    reader.transferTo(writer);
                }
            }
        }
    }

    private OpenOption[] openOptions() {
        return overwrite
                ? new OpenOption[]{StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE}
                : new OpenOption[]{StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE};
    }
}
