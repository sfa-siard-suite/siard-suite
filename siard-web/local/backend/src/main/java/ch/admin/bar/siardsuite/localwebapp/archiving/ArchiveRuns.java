package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunDto.TableRecords;
import ch.admin.bar.siardsuite.localwebapp.preview.DatabasePreviews;
import ch.admin.bar.siardsuite.localwebapp.preview.PreviewProblem;
import ch.admin.bar.siardsuite.localwebapp.web.LocalScopeResolver;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveId;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveLease;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import ch.admin.bar.siardsuite.webcore.archive.PartFile;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The agent's archive runs (design D1, D4, D5): at most one is running. It claims the ready preview and holds the
 * lease of the preview's archive to its end, so nothing closes the connection meanwhile. An ended run stays readable
 * until the next one starts.
 */
@ApplicationScoped
public class ArchiveRuns {

    static final String TARGET_NOT_WRITABLE = "urn:siard-suite:target-not-writable";

    private static final Logger LOG = LoggerFactory.getLogger(ArchiveRuns.class);
    private static final int CONNECTION_CHECK_SECONDS = 5;

    private final ExecutorService jobs = Executors.newVirtualThreadPerTaskExecutor();

    @Inject
    DatabasePreviews previews;

    @Inject
    ArchiveRegistry registry;

    @Inject
    LocalScopeResolver scopes;

    @Inject
    ArchiveRunWriter writer;

    private ArchiveRun current;

    /**
     * Checks the request and starts the run.
     *
     * @throws ProblemException 400 for a malformed request, 404 for a preview that is unknown or not ready, 409 with
     *                          the type {@link DatabasePreviews#RUN_RUNNING} or {@link ArchiveRegistry#TARGET_OPEN},
     *                          422 with the type {@link #TARGET_NOT_WRITABLE}, 503 if the preview's archive is busy
     */
    public synchronized ArchiveRun start(ArchiveRunRequest request) {
        if (request == null) {
            throw new ProblemException(400, "body is required");
        }
        Path target = request.checkedTarget();
        DatabasePreviews.Claim claim = previews.claim(request.previewId())
                .orElseThrow(() -> new ProblemException(404, "Unknown database preview, or it is not ready"));
        ArchiveLease lease = null;
        try {
            lease = registry.acquire(scopes.scope(), claim.archiveId());
            checkTarget(target);
            if (ArchiveRunRequest.FULL.equals(request.kind()) && request.storeLobsExternally()) {
                // replaced by task 2.5; until then a run must not put them into the archive file without saying so
                throw new ProblemException(501, "A folder for large objects is not supported yet");
            }
            ArchiveRun run = new ArchiveRun(ArchiveId.random().value(), lease.archive().getMetaData().getDbName(),
                    request, target);
            ArchiveLease held = lease;
            jobs.submit(() -> run(run, claim.connection(), held));
            current = run;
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

    @PreDestroy
    void shutdown() {
        jobs.shutdownNow();
    }

    private void checkTarget(Path target) {
        Path folder = target.getParent();
        if (!Files.isDirectory(folder) || !Files.isWritable(folder)) {
            throw new ProblemException(422, TARGET_NOT_WRITABLE,
                    "The target's folder does not exist or may not be written", null);
        }
        registry.checkNotOpen(target);
    }

    private void run(ArchiveRun run, Connection connection, ArchiveLease lease) {
        List<TableRecords> tables = null;
        Throwable failure = null;
        try {
            tables = write(run, connection, lease.file());
        } catch (Exception | Error e) {
            failure = e;
        }
        // the final state is published last: whoever sees it can use the preview again at once
        try {
            lease.close();
            if (keepsPreview(run, connection, failure)) {
                previews.giveBack();
            } else {
                previews.giveBackClosed();
            }
        } finally {
            end(run, tables, failure);
        }
    }

    /** Writes the part file and renames it to the target; on any failure the part file is deleted. */
    private List<TableRecords> write(ArchiveRun run, Connection connection, Path previewFile)
            throws IOException, SQLException {
        Path part = PartFile.of(run.target());
        try {
            // one left by a crash
            Files.deleteIfExists(part);
            List<TableRecords> tables = null;
            if (run.isFull()) {
                tables = writer.writeFull(run, connection, part);
            } else {
                writer.writeMetadata(run, previewFile, part);
            }
            PartFile.checkOpens(part);
            if (run.cancelRequested()) {
                throw new IOException("cancelled");
            }
            PartFile.rename(part, run.target());
            return tables;
        } catch (IOException | SQLException | RuntimeException | Error e) {
            try {
                Files.deleteIfExists(part);
            } catch (IOException deleteFailure) {
                LOG.warn("The incomplete archive could not be deleted", deleteFailure);
            }
            throw e;
        }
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

    private static void end(ArchiveRun run, List<TableRecords> tables, Throwable failure) {
        if (failure == null) {
            run.done(tables);
        } else if (run.cancelRequested()) {
            run.cancelled();
        } else {
            // class and SQLState only: driver messages may echo connection properties
            LOG.warn("Archive run failed ({}, SQLState {})", failure.getClass().getName(),
                    PreviewProblem.sqlState(failure));
            run.failed(ArchiveRunState.OTHER);
        }
    }
}
