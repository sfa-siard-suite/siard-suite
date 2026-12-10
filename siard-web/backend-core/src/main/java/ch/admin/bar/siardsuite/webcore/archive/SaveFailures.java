package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siardsuite.webcore.error.ProblemException;

import java.io.IOException;
import java.nio.file.AccessDeniedException;
import java.nio.file.FileSystemException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;

/**
 * Problem details of a failed save (design D15): the cause is found by checking the file's state after the
 * error, not by parsing error messages, which depend on the OS language.
 */
final class SaveFailures {

    static final String ARCHIVE_CHANGED = "urn:siard-suite:archive-changed";
    static final String ARCHIVE_NOT_REOPENED = "urn:siard-suite:archive-not-reopened";

    static final String MISSING = "missing";
    static final String READ_ONLY = "read-only";
    static final String DISK_FULL = "disk-full";
    static final String IN_USE = "in-use";
    static final String OTHER = "other";

    /** When the error happened: while opening the file for writing, or later. */
    enum Phase { OPENING, WRITING }

    private SaveFailures() {
    }

    /** The problem for a save that failed with {@code error}, with the archive still open. */
    static ProblemException failed(Path file, Throwable error, Phase phase) {
        String cause = cause(file, error, phase, usableSpace(file));
        return new ProblemException(READ_ONLY.equals(cause) ? 422 : 500, null, detail(cause, error), cause);
    }

    /** The problem for a save after which the archive could not be reopened, so it is closed. */
    static ProblemException notReopened(Path file, Throwable error) {
        String cause = cause(file, error, Phase.WRITING, usableSpace(file));
        return new ProblemException(500, ARCHIVE_NOT_REOPENED,
                "The archive could not be reopened after saving and its file may be damaged. " + detail(cause, error),
                cause);
    }

    /** The problem for a file that the agent may not write, found before writing. */
    static ProblemException readOnly() {
        return new ProblemException(422, null, detail(READ_ONLY, null), READ_ONLY);
    }

    static String cause(Path file, Throwable error, Phase phase, long usableSpace) {
        if (has(error, NoSuchFileException.class) || !Files.exists(file)) {
            return MISSING;
        }
        if (has(error, AccessDeniedException.class) || !Files.isWritable(file)) {
            return READ_ONLY;
        }
        try {
            if (usableSpace >= 0 && usableSpace < Files.size(file)) {
                return DISK_FULL;
            }
        } catch (IOException e) {
            // the size is unknown, so the space cannot be judged
        }
        if (phase == Phase.OPENING && has(error, FileSystemException.class)) {
            return IN_USE;
        }
        return OTHER;
    }

    private static String detail(String cause, Throwable error) {
        return switch (cause) {
            case MISSING -> "The archive file was moved or deleted.";
            case READ_ONLY -> "The archive file is read-only.";
            case DISK_FULL -> "There is not enough disk space.";
            case IN_USE -> "The archive file is open in another program.";
            default -> error == null || error.getMessage() == null ? "The archive could not be saved."
                    : error.getMessage();
        };
    }

    /**
     * Usable space of the file's file store, or -1 if unknown. A save may move every entry after the metadata,
     * so up to the file's size is still to be written.
     */
    private static long usableSpace(Path file) {
        try {
            Path folder = file.toAbsolutePath().getParent();
            return Files.getFileStore(folder).getUsableSpace();
        } catch (IOException | RuntimeException e) {
            return -1;
        }
    }

    private static boolean has(Throwable error, Class<? extends Throwable> type) {
        for (Throwable t = error; t != null; t = t.getCause()) {
            if (type.isInstance(t)) {
                return true;
            }
        }
        return false;
    }
}
