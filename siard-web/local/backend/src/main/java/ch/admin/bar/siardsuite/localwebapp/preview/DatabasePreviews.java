package ch.admin.bar.siardsuite.localwebapp.preview;

import ch.admin.bar.siardsuite.localwebapp.database.DbmsConnectionData;
import ch.admin.bar.siardsuite.localwebapp.web.LocalScopeResolver;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveId;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveScope;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.sql.Connection;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The agent's database preview (design D1, D3): at most one exists; starting another closes it.
 * A ready preview's archive is in the registry, whose release closes the connection and deletes
 * the temporary file, so closing, idle eviction and shutdown all free both.
 * <p>
 * An archive run claims the ready preview for its whole time (design D5 of add-archive-run). Until it is given back,
 * the preview can be neither closed nor replaced.
 */
@ApplicationScoped
public class DatabasePreviews {

    /** Problem type of a request that is refused because an archive run is running. */
    public static final String RUN_RUNNING = "urn:siard-suite:archive-run-running";

    /**
     * Exclusive use of the ready preview by one archive run: while the run holds it, nobody else can use,
     * replace or delete the preview (design D5). The run gives it back at its end, open or closed
     * (giveBack, giveBackClosed). Holds what the run needs: the preview's id, its archive's id in the
     * registry and its database connection.
     */
    public record Claim(String previewId, ArchiveId archiveId, Connection connection) {
    }

    private static final Logger LOG = LoggerFactory.getLogger(DatabasePreviews.class);

    // a job blocks on JDBC for its whole run; a virtual thread per job keeps a cancelled job that
    // is still finishing from delaying the next one
    private final ExecutorService jobs = Executors.newVirtualThreadPerTaskExecutor();

    @Inject
    JdbcPreviewLoader loader;

    @Inject
    ArchiveRegistry registry;

    @Inject
    LocalScopeResolver scopes;

    private Preview current;
    private boolean claimed;

    /**
     * Starts a preview of a request without {@link PreviewRequest#problem()}; closes an earlier one.
     *
     * @throws ProblemException 409 {@link #RUN_RUNNING} while an archive run uses the earlier one
     */
    public synchronized Preview start(PreviewRequest request) {
        checkNotClaimed();
        if (current != null) {
            close(current);
        }
        Preview preview = new Preview(ArchiveId.random().value());
        current = preview;
        DbmsConnectionData database = request.connectionData();
        ArchiveScope scope = scopes.scope();
        jobs.submit(() -> run(preview, database, scope));
        return preview;
    }

    public synchronized Optional<Preview> find(String id) {
        return Optional.ofNullable(current).filter(preview -> preview.id().equals(id));
    }

    /**
     * Hands the preview's archive and connection to an archive run; empty if there is no such preview or it is not
     * ready. The run ends the claim with {@link #giveBack} or {@link #giveBackClosed}.
     *
     * @throws ProblemException 409 {@link #RUN_RUNNING} if a run has claimed the preview already
     */
    public synchronized Optional<Claim> claim(String id) {
        checkNotClaimed();
        Optional<Claim> claim = find(id)
                .filter(preview -> preview.state() instanceof PreviewState.Ready)
                .map(preview -> new Claim(id,
                        new ArchiveId(((PreviewState.Ready) preview.state()).archiveId()), preview.connection()));
        claimed = claim.isPresent();
        return claim;
    }

    /** Ends the claim; the preview stays open. */
    public synchronized void giveBack() {
        claimed = false;
    }

    /** Ends the claim and closes the preview. The run must have closed its lease of the archive before. */
    public synchronized void giveBackClosed() {
        claimed = false;
        if (current != null) {
            close(current);
            current = null;
        }
    }

    private void checkNotClaimed() {
        if (claimed) {
            throw new ProblemException(409, RUN_RUNNING, "A database is being archived", null);
        }
    }

    /**
     * Cancels or closes the preview; false if there is no such preview.
     *
     * @throws ProblemException 409 {@link #RUN_RUNNING} while an archive run uses it
     */
    public synchronized boolean delete(String id) {
        if (find(id).isEmpty()) {
            return false;
        }
        checkNotClaimed();
        close(current);
        current = null;
        return true;
    }

    @PreDestroy
    synchronized void shutdown() {
        if (current != null) {
            close(current);
            current = null;
        }
        jobs.shutdownNow();
    }

    private void close(Preview preview) {
        if (preview.cancel() instanceof PreviewState.Ready ready) {
            closeArchive(new ArchiveId(ready.archiveId()));
        }
    }

    private void closeArchive(ArchiveId archiveId) {
        try {
            registry.close(scopes.scope(), archiveId);
        } catch (ProblemException e) {
            // 404: closed by its idle timeout or through the archive API; its release has run
            if (e.status() != 404) {
                LOG.warn("Database preview archive could not be closed ({}), it stays open until its idle timeout",
                        e.status());
            }
        }
    }

    private void run(Preview preview, DbmsConnectionData database, ArchiveScope scope) {
        JdbcPreviewLoader.Loaded loaded;
        try {
            loaded = loader.load(database, preview, preview::connected);
        } catch (Exception | Error e) {
            if (!preview.cancelRequested()) {
                // class and SQLState only: driver messages may echo connection properties
                LOG.warn("Database preview failed ({}, SQLState {})", e.getClass().getName(),
                        PreviewProblem.sqlState(e));
                preview.fail(PreviewProblem.of(e));
            }
            return;
        }
        ArchiveId archiveId;
        try {
            // on failure the registry runs the release itself
            archiveId = registry.register(scope, loaded.file(), () -> {
                Releases.close(loaded.connection());
                Releases.delete(loaded.file());
            });
        } catch (Exception e) {
            LOG.warn("Database preview could not be opened ({})", e.getClass().getName());
            preview.fail(PreviewProblem.OTHER);
            return;
        }
        if (!preview.ready(archiveId.value())) {
            closeArchive(archiveId);
        }
    }
}
