package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;

import java.io.IOException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

/**
 * An archive that is written next to its target as {@code <target>.part} and takes the target's place only when it
 * is complete, so the target path never holds a half-written file.
 */
public final class PartFile {

    private PartFile() {
    }

    public static Path of(Path target) {
        return target.resolveSibling(target.getFileName() + ".part");
    }

    /** Opens the file read-only and closes it again; fails if it is not a readable archive. */
    public static void checkOpens(Path file) throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.openReadOnly(file.toFile());
        archive.close();
    }

    /** Renames the part file to the target, replacing a file there in one step where the file system allows it. */
    public static void rename(Path part, Path target) throws IOException {
        try {
            Files.move(part, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (AtomicMoveNotSupportedException e) {
            Files.move(part, target, StandardCopyOption.REPLACE_EXISTING);
        }
    }
}
