package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siardsuite.webcore.archive.PartFile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.file.DirectoryIteratorException;
import java.nio.file.DirectoryStream;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.FileSystemException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.Optional;
import java.util.stream.Stream;

/**
 * What one run writes (design D4, D7): the archive and, if wanted, its folder for large objects. Both are written
 * under a {@code .part} name and take their final names together once the archive is complete. Used by the run's
 * thread only.
 */
class ArchiveFiles {

    private static final Logger LOG = LoggerFactory.getLogger(ArchiveFiles.class);
    private static final String EXTENSION = ".siard";
    private static final long NEARLY_FULL_BYTES = 10_000_000;

    private final Path targetSiardFile;
    private final Path incompleteSiardFile;
    private final boolean storeLobsExternally;
    private final Path lobParentFolder;
    private final boolean replaceLobFolder;
    private final FileMoves moves;
    private final LobFolder targetLobFolder;
    // whether the archive names a folder: only if it has a column for large objects
    private boolean usesLobFolder;

    /** Where the complete archive is; {@code lobFolder} is null if no large object was stored in one. */
    record Saved(Path siardFile, Path lobFolder) {
    }

    /**
     * @param lobParentFolder  the folder in which the folder for large objects is created; null: next to the archive
     * @param replaceLobFolder whether the user agreed to replace an existing folder for large objects
     */
    ArchiveFiles(Path targetSiardFile, boolean storeLobsExternally, Path lobParentFolder, boolean replaceLobFolder,
                 FileMoves moves) {
        this.targetSiardFile = targetSiardFile;
        this.incompleteSiardFile = PartFile.of(targetSiardFile);
        this.storeLobsExternally = storeLobsExternally;
        this.lobParentFolder = lobParentFolder;
        this.replaceLobFolder = replaceLobFolder;
        this.moves = moves;
        this.targetLobFolder = LobFolder.of(targetSiardFile, lobParentFolder);
    }

    /** The file name without {@code .siard}. */
    static String baseName(Path file) {
        String name = file.getFileName().toString();
        return hasExtension(name) ? name.substring(0, name.length() - EXTENSION.length()) : name;
    }

    /** Whether {@code path} is a folder itself, not a link to one. */
    static boolean isFolder(Path path) {
        try {
            return isFolder(attributes(path));
        } catch (IOException e) {
            return false;
        }
    }

    /** Whether anything has this name, also a link that leads nowhere. */
    static boolean exists(Path path) {
        return Files.exists(path, LinkOption.NOFOLLOW_LINKS);
    }

    /**
     * The archive file until it is complete, for example {@code mydb.siard.part}; {@link #complete} gives it its final
     * name.
     */
    Path incompleteSiardFile() {
        return incompleteSiardFile;
    }

    /** Deletes what a crash left under the names of this run. */
    void deleteLeftovers() throws IOException {
        Files.deleteIfExists(incompleteSiardFile);
        if (storeLobsExternally) {
            deleteTree(targetLobFolder.incompleteLobFolder().path());
        }
    }

    /**
     * Makes siard-api store large objects in the part folder. To be called when the structure is known and before
     * the first record is written.
     */
    void useIncompleteLobFolder(Archive archive) throws IOException {
        // the views are already tables here, if they are archived as such
        if (storeLobsExternally && LobFolder.isNeeded(archive, false)) {
            archive.getMetaData().setLobFolder(targetLobFolder.incompleteLobFolder().uri());
            LobFolder.setSubfolders(archive);
            usesLobFolder = true;
        }
    }

    /** Sets the folder's final name in the archive. To be called after the last record and before closing. */
    void useTargetLobFolder(Archive archive) throws IOException {
        if (usesLobFolder) {
            archive.getMetaData().setLobFolder(targetLobFolder.uri());
        }
    }

    /**
     * Gives the complete archive and its folder their final names. If the old ones cannot be replaced, they stay as
     * they are and the new archive gets the next free name.
     */
    Saved complete() throws IOException {
        // siard-api creates the folder with the first large object
        boolean storedLobs = usesLobFolder && exists(targetLobFolder.incompleteLobFolder().path());
        try {
            moveToTarget(storedLobs);
            return new Saved(targetSiardFile, storedLobs ? targetLobFolder.path() : null);
        } catch (IOException e) {
            LOG.warn("{} or its folder for large objects could not be replaced; the new archive gets another name",
                    targetSiardFile, e);
            return moveToFreeName(storedLobs);
        }
    }

    /** Whether a disk that the run writes to has hardly any space left. */
    boolean isDiskNearlyFull() {
        Path temporaryFolder = Path.of(System.getProperty("java.io.tmpdir"));
        return Stream.of(targetSiardFile.getParent(), targetLobFolder.path().getParent(), temporaryFolder)
                .anyMatch(folder -> isNearlyFull(usableSpace(folder)));
    }

    static boolean isNearlyFull(long usableSpace) {
        return usableSpace >= 0 && usableSpace < NEARLY_FULL_BYTES;
    }

    /** The usable space of the folder's disk, or -1 if it is unknown. */
    private static long usableSpace(Path folder) {
        try {
            return Files.getFileStore(folder).getUsableSpace();
        } catch (IOException | RuntimeException e) {
            return -1;
        }
    }

    /**
     * Which of the two could not be written, the archive file or the folder for large objects: by the path the failure
     * names, or else by the state of both, because siard-api's failures often name none. Empty if both can be written.
     */
    Optional<String> notWritable(Throwable failure) {
        Path incompleteLobFolder = targetLobFolder.incompleteLobFolder().path();
        if (storeLobsExternally && (mentionsPath(failure, incompleteLobFolder)
                || mentionsPath(failure, targetLobFolder.path())
                || !canWrite(incompleteLobFolder))) {
            return Optional.of(ArchiveRunProblem.LOB_FOLDER_NOT_WRITABLE);
        }
        if (mentionsPath(failure, incompleteSiardFile) || mentionsPath(failure, targetSiardFile)
                || !canWrite(incompleteSiardFile) || !exists(incompleteSiardFile)) {
            return Optional.of(ArchiveRunProblem.TARGET_NOT_WRITABLE);
        }
        return Optional.empty();
    }

    private static boolean canWrite(Path path) {
        return Files.isWritable(path.getParent()) && (!exists(path) || Files.isWritable(path));
    }

    /** Whether the failure mentions the path or something in it. */
    private static boolean mentionsPath(Throwable failure, Path path) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause() == cause ? null : cause.getCause()) {
            if (cause instanceof FileSystemException file
                    && (isIn(file.getFile(), path) || isIn(file.getOtherFile(), path))) {
                return true;
            }
        }
        return false;
    }

    private static boolean isIn(String file, Path path) {
        return file != null && Path.of(file).startsWith(path);
    }

    /** Deletes what the run has written so far. */
    void discard() {
        try {
            Files.deleteIfExists(incompleteSiardFile);
        } catch (IOException e) {
            LOG.warn("The incomplete archive {} could not be deleted", incompleteSiardFile, e);
        }
        if (storeLobsExternally) {
            Path incompleteLobFolder = targetLobFolder.incompleteLobFolder().path();
            try {
                deleteTree(incompleteLobFolder);
            } catch (IOException e) {
                LOG.warn("The incomplete folder for large objects {} could not be deleted", incompleteLobFolder, e);
            }
        }
    }

    private void moveToTarget(boolean storedLobs) throws IOException {
        Path lobFolder = targetLobFolder.path();
        Path incompleteLobFolder = targetLobFolder.incompleteLobFolder().path();
        Path oldLobFolder = null;
        boolean lobFolderMoved = false;
        try {
            if (usesLobFolder && exists(lobFolder)) {
                if (!replaceLobFolder || !isFolder(lobFolder)) {
                    // it appeared after the start, so the user has not agreed
                    throw new FileAlreadyExistsException(lobFolder.toString());
                }
                Path oldName = freeOldName(lobFolder);
                moves.rename(lobFolder, oldName);
                oldLobFolder = oldName;
            }
            if (storedLobs) {
                moves.rename(incompleteLobFolder, lobFolder);
                lobFolderMoved = true;
            }
            moves.replace(incompleteSiardFile, targetSiardFile);
        } catch (IOException e) {
            if ((!lobFolderMoved || tryRenameBack(lobFolder, incompleteLobFolder)) && oldLobFolder != null) {
                tryRenameBack(oldLobFolder, lobFolder);
            }
            throw e;
        }
        if (oldLobFolder != null) {
            try {
                deleteTree(oldLobFolder);
            } catch (IOException e) {
                LOG.warn("The replaced folder for large objects is still at {}", oldLobFolder, e);
            }
        }
    }

    /**
     * Takes back a rename after a failure. If that fails too, it is only logged, so that the first failure is the one
     * that is thrown.
     *
     * @return whether the old name is restored
     */
    private boolean tryRenameBack(Path from, Path to) {
        try {
            moves.rename(from, to);
            return true;
        } catch (IOException e) {
            LOG.error("{} could not be renamed back to {}", from, to, e);
            return false;
        }
    }

    private Saved moveToFreeName(boolean storedLobs) throws IOException {
        Path freeSiardFile;
        LobFolder freeLobFolder;
        int n = 2;
        do {
            freeSiardFile = targetSiardFile.resolveSibling(numbered(n++));
            freeLobFolder = LobFolder.of(freeSiardFile, lobParentFolder);
        } while (exists(freeSiardFile) || exists(freeLobFolder.path()));

        if (usesLobFolder) {
            Archive archive = ArchiveImpl.newInstance();
            archive.open(incompleteSiardFile.toFile());
            try {
                archive.getMetaData().setLobFolder(freeLobFolder.uri());
            } finally {
                archive.close();
            }
            PartFile.checkOpens(incompleteSiardFile);
        }
        if (storedLobs) {
            moves.rename(targetLobFolder.incompleteLobFolder().path(), freeLobFolder.path());
        }
        try {
            moves.rename(incompleteSiardFile, freeSiardFile);
        } catch (IOException e) {
            if (storedLobs) {
                // back to the name that is deleted after a failure
                tryRenameBack(freeLobFolder.path(), targetLobFolder.incompleteLobFolder().path());
            }
            throw e;
        }
        return new Saved(freeSiardFile, storedLobs ? freeLobFolder.path() : null);
    }

    private String numbered(int n) {
        String name = targetSiardFile.getFileName().toString();
        String base = baseName(targetSiardFile);
        return base + "_" + n + name.substring(base.length());
    }

    /** {@code mydb_lobs.old}, or the next free name: one that exists is not the run's to delete. */
    private static Path freeOldName(Path folder) {
        Path old = folder.resolveSibling(folder.getFileName() + ".old");
        for (int n = 2; exists(old); n++) {
            old = folder.resolveSibling(folder.getFileName() + ".old_" + n);
        }
        return old;
    }

    /** Deletes a file or a folder with its content. A link is deleted itself, never what it points to. */
    private void deleteTree(Path path) throws IOException {
        BasicFileAttributes attributes;
        try {
            attributes = attributes(path);
        } catch (NoSuchFileException e) {
            return;
        }
        if (isFolder(attributes)) {
            try (DirectoryStream<Path> children = moves.list(path)) {
                for (Path child : children) {
                    deleteTree(child);
                }
            } catch (DirectoryIteratorException e) {
                // a read error while iterating arrives unchecked
                throw e.getCause();
            }
        }
        Files.delete(path);
    }

    private static BasicFileAttributes attributes(Path path) throws IOException {
        return Files.readAttributes(path, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
    }

    // a Windows junction, which is a link too, is reported as a directory that is also "other"
    private static boolean isFolder(BasicFileAttributes attributes) {
        return attributes.isDirectory() && !attributes.isOther();
    }

    private static boolean hasExtension(String name) {
        return name.length() > EXTENSION.length()
                && name.regionMatches(true, name.length() - EXTENSION.length(), EXTENSION, 0, EXTENSION.length());
    }
}
