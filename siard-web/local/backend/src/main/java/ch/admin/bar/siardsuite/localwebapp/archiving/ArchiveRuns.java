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
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.io.UncheckedIOException;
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
    static final String LOB_FOLDER_NOT_WRITABLE = "urn:siard-suite:lob-folder-not-writable";
    static final String LOB_FOLDER_EXISTS = "urn:siard-suite:lob-folder-exists";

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

    @Inject
    FileMoves moves;

    private ArchiveRun current;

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
                    request, targetSiardFile);
            ArchiveLease held = lease;
            jobs.submit(() -> run(run, claim.connection(), held, files));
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
        try {
            written = write(run, connection, lease.file(), files);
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
            end(run, written, failure);
        }
    }

    /** Writes the part files and gives them their final names; on any failure they are deleted. */
    private Written write(ArchiveRun run, Connection connection, Path previewFile, ArchiveFiles files)
            throws IOException, SQLException {
        try {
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
        } catch (IOException | SQLException | RuntimeException | Error e) {
            files.discard();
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

    private static void end(ArchiveRun run, Written written, Throwable failure) {
        if (failure == null) {
            run.done(written.tables(), written.saved());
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
