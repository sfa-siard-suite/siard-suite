package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunDto.TableRecords;
import ch.admin.bar.siardsuite.localwebapp.preview.DatabasePreviews;
import ch.admin.bar.siardsuite.localwebapp.preview.PreviewProblem;
import ch.admin.bar.siardsuite.localwebapp.web.LocalScopeResolver;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveId;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveLease;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import ch.admin.bar.siardsuite.webcore.archive.PartFile;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import io.quarkus.runtime.ShutdownEvent;
import jakarta.annotation.PreDestroy;
import jakarta.annotation.Priority;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.inject.Inject;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

/**
 * The agent's archive runs (design D1, D4, D5): at most one is running. It claims the ready preview and holds the
 * lease of the preview's archive to its end, so nothing closes the connection meanwhile. An ended run stays readable
 * until the next one starts.
 */
@ApplicationScoped
public class ArchiveRuns {

    static final String TARGET_NOT_WRITABLE = "urn:siard-suite:target-not-writable";
    static final String LOB_FOLDER_NOT_WRITABLE = "urn:siard-suite:lob-folder-not-writable";
    static final String LOB_FOLDER_EXISTS = "urn:siard-suite:lob-folder-exists";

    private static final Logger LOG = LoggerFactory.getLogger(ArchiveRuns.class);
    private static final int CONNECTION_CHECK_SECONDS = 5;
    /** How long a cancelled run may take to stop by itself before its connection is closed (design D12). */
    static final Duration CANCEL_TIMEOUT = Duration.ofSeconds(10);

    private final ExecutorService jobs = Executors.newVirtualThreadPerTaskExecutor();

    @Inject
    DatabasePreviews previews;

    @Inject
    ArchiveRegistry registry;

    @Inject
    LocalScopeResolver scopes;

    @Inject
    ArchiveRunWriter writer;

    @Inject
    FileMoves moves;

    @ConfigProperty(name = "siard.archives.lock-timeout", defaultValue = "PT30S") //30s
    Duration lockTimeout;

    private ArchiveRun current;
    private volatile Consumer<ArchiveRunSummary> listener = run -> {
    };

    /**
     * Checks the request and starts the run.
     *
     * @throws ProblemException 400 for a malformed request, 404 for a preview that is unknown or not ready, 409 with
     *                          the type {@link DatabasePreviews#RUN_RUNNING}, {@link ArchiveRegistry#TARGET_OPEN} or
     *                          {@link #LOB_FOLDER_EXISTS}, 422 with the type {@link #TARGET_NOT_WRITABLE} or
     *                          {@link #LOB_FOLDER_NOT_WRITABLE}, 503 if the preview's archive is busy
     */
    public synchronized ArchiveRun start(ArchiveRunRequest request) {
        if (request == null) {
            throw new ProblemException(400, "body is required");
        }
        Path targetSiardFile = request.checkedTargetSiardFile();
        DatabasePreviews.Claim claim = previews.claim(request.previewId())
                .orElseThrow(() -> new ProblemException(404, "Unknown database preview, or it is not ready"));
        ArchiveLease lease = null;
        try {
            lease = registry.acquire(scopes.scope(), claim.archiveId());
            checkTarget(targetSiardFile);
            if (request.usesLobFolder()) {
                checkLobFolder(request, targetSiardFile, lease.archive());
            }
            ArchiveFiles files = new ArchiveFiles(targetSiardFile, request.usesLobFolder(),
                    request.lobParentFolderPath(), request.replaceLobFolder(), moves);
            ArchiveRun run = new ArchiveRun(ArchiveId.random().value(), lease.archive().getMetaData().getDbName(),
                    request, targetSiardFile, claim.connection(), this::changed);
            ArchiveLease held = lease;
            // before the run can end, so that its changes are told after its start
            current = run;
            run.publish();
            jobs.submit(() -> run(run, claim.connection(), held, files));
            return run;
        } catch (RuntimeException e) {
            if (lease != null) {
                lease.close();
            }
            previews.giveBack();
            throw e;
        }
    }

    public synchronized Optional<ArchiveRun> find(String runId) {
        return Optional.ofNullable(current).filter(run -> run.id().equals(runId));
    }

    /** Tells the listener the current run, null if there is none, and then the run after each change. */
    public synchronized void subscribe(Consumer<ArchiveRunSummary> listener) {
        this.listener = listener;
        if (current == null) {
            listener.accept(null);
        } else {
            current.publish();
        }
    }

    private void changed(ArchiveRunSummary run) {
        try {
            listener.accept(run);
        } catch (RuntimeException e) {
            // a run does not fail because its progress could not be sent
            LOG.warn("The state of the archive run could not be sent", e);
        }
    }

    /** Cancels a running run (design D12); an ended one is left as it is. */
    void cancel(ArchiveRun run) {
        if (run.cancel()) {
            jobs.submit(() -> closeConnectionIfStillRunning(run));
        }
    }

    private static void closeConnectionIfStillRunning(ArchiveRun run) {
        try {
            if (!run.awaitEnd(CANCEL_TIMEOUT)) {
                run.closeConnection();
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    // before the registry closes the archives (its observer has the default priority), so the files are deleted
    void onShutdown(@Observes @Priority(1000) ShutdownEvent event) {
        ArchiveRun run;
        synchronized (this) {
            run = current;
        }
        if (run == null || run.state().isFinal()) {
            return;
        }
        run.cancel();
        run.closeConnection();
        try {
            if (!run.awaitEnd(lockTimeout)) {
                LOG.warn("The archive run did not end within {}; its files may be left", lockTimeout);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    @PreDestroy
    void shutdown() {
        jobs.shutdownNow();
    }

    private void checkTarget(Path targetSiardFile) {
        Path folder = targetSiardFile.getParent();
        if (!Files.isDirectory(folder) || !Files.isWritable(folder)) {
            throw new ProblemException(422, TARGET_NOT_WRITABLE,
                    "The target's folder does not exist or may not be written", null);
        }
        registry.checkNotOpen(targetSiardFile);
    }

    private static void checkLobFolder(ArchiveRunRequest request, Path targetSiardFile, Archive preview) {
        Path parentFolder = request.lobParentFolderPath();
        if (parentFolder != null && (!Files.isDirectory(parentFolder) || !Files.isWritable(parentFolder))) {
            throw new ProblemException(422, LOB_FOLDER_NOT_WRITABLE,
                    "The folder for large objects does not exist or may not be written", null);
        }
        Path folder = LobFolder.of(targetSiardFile, parentFolder).path();
        if (!ArchiveFiles.exists(folder) || !needsLobFolder(preview, request.viewsAsTables())) {
            return;
        }
        if (!ArchiveFiles.isFolder(folder)) {
            throw new ProblemException(422, LOB_FOLDER_NOT_WRITABLE,
                    "A file or link has the name of the folder for large objects", null);
        }
        if (!request.replaceLobFolder()) {
            throw new ProblemException(409, LOB_FOLDER_EXISTS, folder.toString(), null);
        }
    }

    private static boolean needsLobFolder(Archive preview, boolean viewsAsTables) {
        try {
            return LobFolder.isNeeded(preview, viewsAsTables);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private record Written(List<TableRecords> tables, ArchiveFiles.Saved saved) {
    }

    private void run(ArchiveRun run, Connection connection, ArchiveLease lease, ArchiveFiles files) {
        Written written = null;
        Throwable failure = null;
        String problem = ArchiveRunProblem.OTHER;
        try {
            written = write(run, connection, lease.file(), files);
        } catch (Exception | Error e) {
            failure = e;
        }
        // the final state is published last: whoever sees it can use the preview again at once
        try {
            boolean previewKept = false;
            try {
                previewKept = keepsPreview(run, connection, failure);
                previewKept &= run.releaseConnection();
                if (failure != null) {
                    try {
                        problem = ArchiveRunProblem.of(failure, previewKept, files);
                    } finally {
                        files.discard();
                    }
                }
            } finally {
                // whatever fails here: without this, no run could be started any more
                lease.close();
                if (previewKept) {
                    previews.giveBack();
                } else {
                    previews.giveBackClosed();
                }
            }
        } finally {
            end(run, written, failure, problem);
        }
    }

    /** Writes the part files and gives them their final names; after a failure the caller deletes them. */
    private Written write(ArchiveRun run, Connection connection, Path previewFile, ArchiveFiles files)
            throws IOException, SQLException {
        files.deleteLeftovers();
        List<TableRecords> tables = null;
        if (run.isFull()) {
            tables = writer.writeFull(run, connection, files);
        } else {
            writer.writeMetadata(run, previewFile, files.incompleteSiardFile());
        }
        PartFile.checkOpens(files.incompleteSiardFile());
        if (run.cancelRequested()) {
            throw new IOException("cancelled");
        }
        return new Written(tables, files.complete());
    }

    /** Whether the preview stays open: not after a full archive, and only with a connection that still works. */
    private static boolean keepsPreview(ArchiveRun run, Connection connection, Throwable failure) {
        if (!run.isFull()) {
            return true;
        }
        if (failure == null) {
            return false;
        }
        try {
            // ends the transaction, which keeps the tables from being changed
            connection.rollback();
            return connection.isValid(CONNECTION_CHECK_SECONDS);
        } catch (SQLException | RuntimeException e) {
            return false;
        }
    }

    private static void end(ArchiveRun run, Written written, Throwable failure, String problem) {
        if (failure == null) {
            run.done(written.tables(), written.saved());
        } else if (run.cancelRequested()) {
            run.cancelled();
        } else {
            // class and SQLState only: driver messages may echo connection properties
            LOG.warn("Archive run failed: {} ({}, SQLState {}, table {})", problem, failure.getClass().getName(),
                    PreviewProblem.sqlState(failure), run.currentTable());
            run.failed(problem);
        }
    }
}
