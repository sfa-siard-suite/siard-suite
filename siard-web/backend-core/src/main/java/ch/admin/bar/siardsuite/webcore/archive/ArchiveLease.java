package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.Archive;

import java.nio.file.Path;
import java.time.Clock;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Exclusive use of an open archive for one request; closing it releases the archive's lock
 * (design D3), also from another thread than the one that acquired it. Closing more than once
 * has no effect. Closing counts as use, so a long lease (an export) does not leave the archive idle.
 */
public final class ArchiveLease implements AutoCloseable {

    private final ArchiveRegistry.Entry entry;
    private final Clock clock;
    private final AtomicBoolean closed = new AtomicBoolean();

    ArchiveLease(ArchiveRegistry.Entry entry, Clock clock) {
        this.entry = entry;
        this.clock = clock;
    }

    public Archive archive() {
        return entry.archive;
    }

    /** The archive file's revision as of the last load or save (design D4 of edit-archive-metadata). */
    public String revision() {
        return entry.revision;
    }

    public Path file() {
        return entry.file;
    }

    RowCursors cursors() {
        return entry.cursors;
    }

    @Override
    public void close() {
        if (closed.compareAndSet(false, true)) {
            entry.lastUsed = clock.instant();
            entry.lock.release();
        }
    }
}
