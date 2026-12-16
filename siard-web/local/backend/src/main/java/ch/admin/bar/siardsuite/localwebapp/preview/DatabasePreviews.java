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

import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The agent's database preview (design D1, D3): at most one exists; starting another closes it.
 * A ready preview's archive is in the registry, whose release closes the connection and deletes
 * the temporary file, so closing, idle eviction and shutdown all free both.
 */
@ApplicationScoped
public class DatabasePreviews {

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

    /** Starts a preview of a request without {@link PreviewRequest#problem()}; closes an earlier one. */
    public synchronized Preview start(PreviewRequest request) {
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

    /** Cancels or closes the preview; false if there is no such preview. */
    public synchronized boolean delete(String id) {
        if (find(id).isEmpty()) {
            return false;
        }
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
