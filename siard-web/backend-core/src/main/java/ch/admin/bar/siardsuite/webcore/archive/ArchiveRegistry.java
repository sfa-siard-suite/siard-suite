package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ChangeDto;
import ch.admin.bar.siardsuite.webcore.archive.SaveFailures.Phase;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import io.quarkus.runtime.ShutdownEvent;
import io.quarkus.scheduler.Scheduled;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.inject.Inject;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.file.AccessDeniedException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Holds the open archives of all scopes (design D1-D3): registration with limits, lookup by
 * {@code (scope, id)} under the archive's lock, explicit close, idle eviction and release on
 * shutdown. Every registered archive's {@code onRelease} runs exactly once, on whichever path
 * ends it.
 */
@ApplicationScoped
public class ArchiveRegistry {

    private static final Logger LOG = LoggerFactory.getLogger(ArchiveRegistry.class);

    static final class Entry {
        final ArchiveId id;
        final ArchiveScope scope;
        final Path file;
        // replaced by a save, which reopens the file (design D5 of the change edit-archive-metadata)
        volatile Archive archive;
        volatile String revision;
        // a semaphore, not a ReentrantLock: a streamed download releases it on another thread (design D3)
        final Semaphore lock = new Semaphore(1);
        final Runnable onRelease;
        final RowCursors cursors;
        volatile Instant lastUsed;

        Entry(ArchiveId id, ArchiveScope scope, Path file, Archive archive, String revision, Runnable onRelease,
              Instant now, AtomicLong recordsRead) {
            this.id = id;
            this.scope = scope;
            this.file = file;
            this.archive = archive;
            this.revision = revision;
            this.onRelease = onRelease;
            this.lastUsed = now;
            this.cursors = new RowCursors(recordsRead);
        }
    }

    /** Problem type of a Save as whose target is another open archive. */
    public static final String TARGET_OPEN = "urn:siard-suite:target-open";

    private final Map<ArchiveId, Entry> entries = new ConcurrentHashMap<>();
    // registrations counted against the limits while their archive is being opened
    private final Map<ArchiveScope, Integer> pending = new ConcurrentHashMap<>();
    private final AtomicLong recordsRead = new AtomicLong();
    // saves (Save and Save as) that have not ended; guarded by this registry's monitor (design D14)
    private int runningSaves;

    @Inject
    Clock clock;

    @Inject
    MetadataWriter writer;

    @ConfigProperty(name = "siard.archives.max-per-scope", defaultValue = "5")
    int maxPerScope;

    @ConfigProperty(name = "siard.archives.max-total", defaultValue = "50")
    int maxTotal;

    @ConfigProperty(name = "siard.archives.idle-timeout", defaultValue = "PT30M")
    Duration idleTimeout;

    @ConfigProperty(name = "siard.archives.lock-timeout", defaultValue = "PT30S")
    Duration lockTimeout;

    /**
     * Opens {@code file} read-only for {@code scope}. On any failure {@code onRelease} has run once
     * and nothing is retained.
     *
     * @throws ProblemException 429 if a limit is reached
     * @throws IOException      if the file is not a readable SIARD archive
     */
    public ArchiveId register(ArchiveScope scope, Path file, Runnable onRelease) throws IOException {
        reserve(scope, onRelease);
        Archive archive;
        String revision;
        try {
            archive = ArchiveImpl.newInstance();
            archive.openReadOnly(file.toFile());
            revision = revision(file);
        } catch (IOException | RuntimeException e) {
            unreserve(scope);
            onRelease.run();
            throw e instanceof IOException io ? io : new IOException("Archive cannot be opened", e);
        }
        ArchiveId id = ArchiveId.random();
        synchronized (this) {
            entries.put(id, new Entry(id, scope, file, archive, revision, onRelease, clock.instant(), recordsRead));
            unreserve(scope);
        }
        return id;
    }

    private synchronized void reserve(ArchiveScope scope, Runnable onRelease) {
        long inScope = entries.values().stream().filter(e -> e.scope.equals(scope)).count()
                + pending.getOrDefault(scope, 0);
        long total = entries.size() + pending.values().stream().mapToInt(Integer::intValue).sum();
        if (inScope >= maxPerScope || total >= maxTotal) {
            onRelease.run();
            throw new ProblemException(429, "Too many open archives");
        }
        pending.merge(scope, 1, Integer::sum);
    }

    private synchronized void unreserve(ArchiveScope scope) {
        pending.computeIfPresent(scope, (s, n) -> n > 1 ? n - 1 : null);
    }

    /**
     * Takes the archive's lock for one request. A foreign, unknown or closed id gives the same 404.
     *
     * @throws ProblemException 404 if there is no such archive in the scope, 503 if the lock
     *                          cannot be taken within the lock timeout
     */
    public ArchiveLease acquire(ArchiveScope scope, ArchiveId id) {
        Entry entry = find(scope, id);
        lock(entry);
        if (entries.get(id) != entry) {
            entry.lock.release();
            throw notFound();
        }
        entry.lastUsed = clock.instant();
        return new ArchiveLease(entry, clock);
    }

    /**
     * Closes the archive and runs its {@code onRelease}.
     *
     * @throws ProblemException 404 if there is no such archive in the scope
     */
    public void close(ArchiveScope scope, ArchiveId id) {
        Entry entry = find(scope, id);
        lock(entry);
        try {
            if (!entries.remove(id, entry)) {
                throw notFound();
            }
            release(entry);
        } finally {
            entry.lock.release();
        }
    }

    /**
     * Writes metadata changes into the archive file under the archive's lock and returns the new revision
     * (design D5 of the change edit-archive-metadata). The archive stays open read-only; only within this call
     * is the file closed, written and reopened.
     *
     * @throws ProblemException 404 if there is no such archive in the scope; 422 for a SIARD 1.0 archive, an
     *                          invalid change or a file that may not be written; 409 if the file changed since
     *                          {@code revision}; 500 with a cause if the save failed, with the type
     *                          {@code archive-not-reopened} if the archive could not be reopened and was closed
     */
    public String saveMetadata(ArchiveScope scope, ArchiveId id, String revision, List<ChangeDto> changes) {
        Entry entry = find(scope, id);
        saveStarted();
        try {
            lock(entry);
        } catch (ProblemException e) {
            saveEnded();
            throw e;
        }
        try {
            if (entries.get(id) != entry) {
                throw notFound();
            }
            entry.lastUsed = clock.instant();
            if (!formatEditable(entry.archive)) {
                throw new ProblemException(422, "A SIARD 1.0 archive cannot be edited");
            }
            MetadataEdits.validate(entry.archive, changes);
            checkUnchanged(entry, revision);
            if (!Files.isWritable(entry.file)) {
                throw SaveFailures.readOnly();
            }
            probeWritable(entry.file);
            return write(entry, changes);
        } finally {
            entry.lock.release();
            saveEnded();
        }
    }

    /**
     * Writes the archive with metadata changes to {@code target} and opens the target in the archive's place
     * (design D6 of the change edit-archive-metadata). The archive file is only read. The copy is written as
     * {@code <target>.part} and renamed to {@code target} when complete, so an existing target keeps its bytes until
     * then and after a failure. The target replaces the archive in the registry, so it is not counted against the
     * limits; the archive is closed only once the target is open, and stays open on any failure.
     *
     * @param acceptChangedFile whether to write even if the archive file changed on disk since {@code revision}
     * @return the target's archive id
     * @throws ProblemException 404 if there is no such archive in the scope; 422 for a SIARD 1.0 archive, an
     *                          invalid change, or the archive's own file as the target; 409 if the target is another
     *                          open archive, or with the type {@code archive-changed} if the file changed since
     *                          {@code revision}; 422 or 500 with a cause if writing or opening the target failed
     */
    public ArchiveId saveAs(ArchiveScope scope, ArchiveId id, String revision, boolean acceptChangedFile,
                            List<ChangeDto> changes, Path target) {
        Entry entry = find(scope, id);
        saveStarted();
        try {
            lock(entry);
        } catch (ProblemException e) {
            saveEnded();
            throw e;
        }
        try {
            if (entries.get(id) != entry) {
                throw notFound();
            }
            entry.lastUsed = clock.instant();
            if (!formatEditable(entry.archive)) {
                throw new ProblemException(422, "A SIARD 1.0 archive cannot be edited");
            }
            MetadataEdits.validate(entry.archive, changes);
            checkTarget(entry, target);
            if (!acceptChangedFile) {
                checkUnchanged(entry, revision);
            }
            writeCopy(entry.file, target, changes);
            return replace(entry, target);
        } finally {
            entry.lock.release();
            saveEnded();
        }
    }

    /** Number of saves (Save and Save as) that have not ended (design D14 of edit-archive-metadata). */
    public synchronized int runningSaves() {
        return runningSaves;
    }

    private synchronized void saveStarted() {
        runningSaves++;
    }

    private synchronized void saveEnded() {
        runningSaves--;
        notifyAll();
    }

    private synchronized void awaitSavesEnded() throws InterruptedException {
        while (runningSaves > 0) {
            wait();
        }
    }

    /** Whether the archive's metadata may be edited: not for SIARD 1.0 (design D7 of edit-archive-metadata). */
    static boolean formatEditable(Archive archive) {
        return !(archive instanceof ArchiveImpl impl)
                || !Archive.sMETA_DATA_VERSION_1_0.equals(impl.getPreviousMetaDataVersion());
    }

    /** The file's revision: its size and last-modified time (design D4 of edit-archive-metadata). */
    static String revision(Path file) throws IOException {
        return Files.size(file) + "-" + Files.getLastModifiedTime(file).toMillis();
    }

    private static void checkUnchanged(Entry entry, String revision) {
        String current;
        try {
            current = revision(entry.file);
        } catch (IOException e) {
            throw SaveFailures.failed(entry.file, e, Phase.OPENING);
        }
        if (!current.equals(revision)) {
            throw new ProblemException(409, SaveFailures.ARCHIVE_CHANGED,
                    "The archive file changed since it was loaded", null);
        }
    }

    /**
     * The target must not be a file an archive is open from: the archive's own file is a 422, another open archive
     * a 409. {@code isSameFile} follows the file system's own rules, such as case-insensitive names on Windows and
     * usually on macOS; a target that does not exist yet cannot be an open archive.
     */
    private void checkTarget(Entry source, Path target) {
        if (!Files.exists(target)) {
            return;
        }
        if (sameFile(source.file, target)) {
            throw new ProblemException(422, "The target is the archive's own file; use Save");
        }
        for (Entry other : entries.values()) {
            if (sameFile(other.file, target)) {
                throw new ProblemException(409, TARGET_OPEN, "The target file is open in SIARD Suite", null);
            }
        }
    }

    private static boolean sameFile(Path a, Path b) {
        try {
            return Files.isSameFile(a, b);
        } catch (IOException e) {
            return false;
        }
    }

    /**
     * Copies {@code source} to {@code <target>.part}, writes the changes into it, checks that it opens as an archive
     * and only then renames it to {@code target} (replacing a file there, in one step where the file system allows
     * it). On failure the part file is deleted, so an existing target keeps its bytes.
     */
    private void writeCopy(Path source, Path target, List<ChangeDto> changes) {
        Path part = target.resolveSibling(target.getFileName() + ".part");
        try {
            Files.copy(source, part, StandardCopyOption.REPLACE_EXISTING);
            // the copy keeps the source's permissions (POSIX mode, the Windows read-only attribute), but a read-only
            // source is a reason to use Save as, so the new file must be writable
            if (!part.toFile().setWritable(true, true)) {
                throw new AccessDeniedException(part.toString(), null, "The copy could not be made writable");
            }
            writer.write(part, changes);
            checkOpens(part);
            try {
                Files.move(part, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(part, target, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException | RuntimeException e) {
            LOG.warn("Saving a copy of an archive failed", e);
            // classified before the part file is deleted, so its size and folder can still be checked
            ProblemException failure = SaveFailures.failed(Files.exists(part) ? part : target, e, Phase.WRITING);
            try {
                Files.deleteIfExists(part);
            } catch (IOException deleteFailure) {
                LOG.warn("The incomplete copy could not be deleted", deleteFailure);
            }
            throw failure;
        }
    }

    /** Opens the file read-only and closes it again; fails if it is not a readable archive. */
    private static void checkOpens(Path file) throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.openReadOnly(file.toFile());
        archive.close();
    }

    /**
     * Opens {@code target} read-only in {@code source}'s place: a new entry of the same scope, which does not count
     * against the limits because the source leaves at the same time. If opening fails, the source stays open.
     */
    private ArchiveId replace(Entry source, Path target) {
        Archive archive = ArchiveImpl.newInstance();
        String revision;
        try {
            archive.openReadOnly(target.toFile());
            revision = revision(target);
        } catch (IOException | RuntimeException e) {
            LOG.warn("The saved copy could not be opened", e);
            try {
                archive.close();
            } catch (IOException | RuntimeException closeFailure) {
                // it was not opened
            }
            throw SaveFailures.failed(target, e, Phase.WRITING);
        }
        ArchiveId id = ArchiveId.random();
        synchronized (this) {
            entries.put(id, new Entry(id, source.scope, target, archive, revision, source.onRelease, clock.instant(),
                    recordsRead));
            entries.remove(source.id, source);
        }
        // the target's entry took over onRelease, so only the archive itself is closed here
        try {
            source.cursors.closeAll();
            source.archive.close();
        } catch (IOException | RuntimeException e) {
            LOG.warn("Archive {} could not be closed cleanly", source.id, e);
        }
        return id;
    }

    /**
     * Opens the file for writing once before the read-only instance is given up, so that a file another program
     * holds (Windows) is reported while the archive stays open.
     */
    private static void probeWritable(Path file) {
        try (FileChannel ignored = FileChannel.open(file, StandardOpenOption.WRITE)) {
            // opening is the check
        } catch (IOException e) {
            throw SaveFailures.failed(file, e, Phase.OPENING);
        }
    }

    private String write(Entry entry, List<ChangeDto> changes) {
        entry.cursors.closeAll();
        try {
            entry.archive.close();
        } catch (IOException | RuntimeException e) {
            LOG.warn("Archive {} could not be closed before saving", entry.id, e);
        }
        Exception writeFailure = null;
        try {
            writer.write(entry.file, changes);
        } catch (IOException | RuntimeException e) {
            LOG.warn("Saving archive {} failed", entry.id, e);
            writeFailure = e;
        }
        try {
            Archive reopened = ArchiveImpl.newInstance();
            reopened.openReadOnly(entry.file.toFile());
            entry.archive = reopened;
            entry.revision = revision(entry.file);
        } catch (IOException | RuntimeException e) {
            LOG.error("Archive {} could not be reopened after saving; it is closed", entry.id, e);
            // the instance is already closed, so only the release callback is left to run
            if (entries.remove(entry.id, entry)) {
                entry.onRelease.run();
            }
            throw SaveFailures.notReopened(entry.file, writeFailure != null ? writeFailure : e);
        }
        if (writeFailure != null) {
            throw SaveFailures.failed(entry.file, writeFailure, Phase.WRITING);
        }
        return entry.revision;
    }

    /** Closes every archive that has not been used for the idle timeout; an archive in use is skipped. */
    @Scheduled(every = "1m")
    public void evictIdle() {
        Instant cutoff = clock.instant().minus(idleTimeout);
        for (Entry entry : List.copyOf(entries.values())) {
            if (entry.lastUsed.isBefore(cutoff) && entry.lock.tryAcquire()) {
                try {
                    if (entry.lastUsed.isBefore(cutoff) && entries.remove(entry.id, entry)) {
                        release(entry);
                    }
                } finally {
                    entry.lock.release();
                }
            }
        }
    }

    void onShutdown(@Observes ShutdownEvent event) {
        closeAll();
    }

    /**
     * Closes every open archive. First waits until no save runs (design D14 of edit-archive-metadata), then at
     * most {@code lock-timeout} per archive for a running request; an archive still locked after that is closed
     * anyway (design D3), so a lock that was never released cannot keep shutdown from completing.
     */
    public void closeAll() {
        try {
            awaitSavesEnded();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        for (Entry entry : List.copyOf(entries.values())) {
            boolean locked = false;
            try {
                locked = entry.lock.tryAcquire(lockTimeout.toMillis(), TimeUnit.MILLISECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            if (!locked) {
                LOG.warn("Archive {} is still in use after {}; closing it anyway", entry.id, lockTimeout);
            }
            try {
                if (entries.remove(entry.id, entry)) {
                    release(entry);
                }
            } finally {
                if (locked) {
                    entry.lock.release();
                }
            }
        }
    }

    /** When the archive was last used, if it is open in the scope. */
    public Optional<Instant> lastUsed(ArchiveScope scope, ArchiveId id) {
        Entry entry = entries.get(id);
        return entry != null && entry.scope.equals(scope) ? Optional.of(entry.lastUsed) : Optional.empty();
    }

    /** Records read from archive files so far, over all archives (paging and search; design D4). */
    public long recordsRead() {
        return recordsRead.get();
    }

    /** Number of open archives over all scopes. */
    public int size() {
        return entries.size();
    }

    private Entry find(ArchiveScope scope, ArchiveId id) {
        Entry entry = entries.get(id);
        if (entry == null || !entry.scope.equals(scope)) {
            throw notFound();
        }
        return entry;
    }

    private void lock(Entry entry) {
        try {
            if (!entry.lock.tryAcquire(lockTimeout.toMillis(), TimeUnit.MILLISECONDS)) {
                throw new ProblemException(503, "The archive is busy, try again later");
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ProblemException(503, "The archive is busy, try again later");
        }
    }

    private static void release(Entry entry) {
        // callers only get here after winning entries.remove(id, entry), so this runs once per entry
        try {
            entry.cursors.closeAll();
            entry.archive.close();
        } catch (IOException | RuntimeException e) {
            LOG.warn("Archive {} could not be closed cleanly", entry.id, e);
        } finally {
            entry.onRelease.run();
        }
    }

    /** Unknown, foreign and closed ids all answer the same 404. */
    static ProblemException notFound() {
        return new ProblemException(404, null);
    }
}
