package ch.admin.bar.siardsuite.localwebapp.export;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import jakarta.annotation.PreDestroy;
import jakarta.annotation.Priority;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.inject.Inject;

import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.Schema;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.export.ExportCancelledException;
import ch.admin.bar.siard2.api.export.ExportException;
import ch.admin.bar.siard2.api.export.ExportListener;
import ch.admin.bar.siard2.api.export.TableExport;
import ch.admin.bar.siard2.api.export.TableExport.TableName;
import ch.admin.bar.siardsuite.localwebapp.files.FilePaths;
import ch.admin.bar.siardsuite.localwebapp.web.LocalScopeResolver;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveId;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveLease;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import io.quarkus.runtime.ShutdownEvent;

/**
 * The agent's table exports (design D8, D10): at most one per archive; each holds its archive's lease for its whole
 * run on a virtual thread of its own. A finished export stays readable until the next export of its archive.
 */
@ApplicationScoped
public class TableExports {

    static final String TARGET_EXISTS = "urn:siard-suite:export-target-exists";
    static final String RUNNING = "urn:siard-suite:export-running";
    static final String UNKNOWN_EXPORT = "Unknown export";

    private static final Logger LOG = LoggerFactory.getLogger(TableExports.class);

    private final ExecutorService jobs = Executors.newVirtualThreadPerTaskExecutor();
    private final Map<String, Export> byArchive = new ConcurrentHashMap<>();

    @Inject
    ArchiveRegistry registry;

    @Inject
    LocalScopeResolver scopes;

    @ConfigProperty(name = "siard.archives.lock-timeout", defaultValue = "PT30S")
    Duration lockTimeout;

    /** Run by the job after each row; replaced in tests to hold an export while it runs. */
    private volatile Runnable afterRow = () -> {
    };

    // a method, not the field: tests reach the bean through its client proxy
    void afterRow(Runnable hook) {
        afterRow = hook;
    }

    /**
     * Checks the request and the target, then starts the export.
     *
     * @throws ProblemException 400 for an invalid request, 404 for an unknown archive, 409 {@link #RUNNING} or
     *                          {@link #TARGET_EXISTS} (detail: the existing path), 503 if the archive is busy
     */
    public Export start(String archiveId, ExportRequest request) {
        if (request == null || !"html".equals(request.format())) {
            throw new ProblemException(400, "format must be html");
        }
        if (request.tables() == null || request.tables().isEmpty() || request.tables().contains(null)) {
            throw new ProblemException(400, "at least one table is required");
        }
        Path folder = FilePaths.parse(request.folder());
        if (!Files.isDirectory(folder) || !Files.isWritable(folder)) {
            throw new ProblemException(400, "folder must be an existing folder the agent may write to");
        }
        synchronized (this) {
            Export earlier = byArchive.get(archiveId);
            if (earlier != null && earlier.running()) {
                throw new ProblemException(409, RUNNING, "An export of this archive is running", null);
            }
            ArchiveLease lease = registry.acquire(scopes.scope(), new ArchiveId(archiveId));
            try {
                Map<TableName, Long> rows = rowsByTable(lease.archive(), request.tables());
                Export export = new Export(ArchiveId.random().value(), archiveId, rows);
                TableExport tableExport = new TableExport(lease.archive(), List.copyOf(rows.keySet()), folder,
                                                          new RowHook(export));
                check(tableExport);
                byArchive.put(archiveId, export);
                jobs.submit(() -> run(export, tableExport, folder, lease));
                return export;
            } catch (RuntimeException e) {
                lease.close();
                throw e;
            }
        }
    }

    public Optional<Export> find(String archiveId, String exportId) {
        return Optional.ofNullable(byArchive.get(archiveId)).filter(export -> export.id().equals(exportId));
    }

    /** The current export of each archive, running or finished. */
    List<Export> all() {
        return List.copyOf(byArchive.values());
    }

    /** Cancels a running export; a finished one is left as it is. False if there is no such export. */
    public boolean cancel(String archiveId, String exportId) {
        Optional<Export> export = find(archiveId, exportId);
        export.ifPresent(Export::cancel);
        return export.isPresent();
    }

    // before the registry closes the archives (its observer has the default priority), so the files are deleted
    void onShutdown(@Observes @Priority(1000) ShutdownEvent event) {
        List<Export> running = byArchive.values().stream().filter(Export::running).toList();
        running.forEach(Export::cancel);
        for (Export export : running) {
            try {
                if (!export.awaitEnd(lockTimeout.toMillis())) {
                    LOG.warn("Export {} did not end within {}; its files may be left", export.id(), lockTimeout);
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            }
        }
    }

    @PreDestroy
    void shutdown() {
        jobs.shutdownNow();
    }

    private static Map<TableName, Long> rowsByTable(Archive archive, List<ExportRequest.ExportTable> tables) {
        Map<TableName, Long> rows = new LinkedHashMap<>();
        for (ExportRequest.ExportTable requested : tables) {
            Schema schema = requested.schema() == null ? null : archive.getSchema(requested.schema());
            Table table = schema == null || requested.table() == null ? null : schema.getTable(requested.table());
            if (table == null) {
                throw new ProblemException(400, "unknown table " + requested.schema() + "." + requested.table());
            }
            rows.put(new TableName(requested.schema(), requested.table()), table.getMetaTable().getRows());
        }
        return rows;
    }

    private static void check(TableExport tableExport) {
        try {
            tableExport.check();
        } catch (ExportException e) {
            // tables and folder are checked before, so what is left is an existing page or LOB folder
            throw new ProblemException(409, TARGET_EXISTS, e.getPath(), null);
        }
    }

    private void run(Export export, TableExport tableExport, Path folder, ArchiveLease lease) {
        try {
            tableExport.run();
            export.end(new ExportState.Done(folder.toString()));
        } catch (ExportCancelledException e) {
            export.end(new ExportState.Cancelled());
        } catch (ExportException e) {
            LOG.warn("Export {} failed: {}", export.id(), e.getMessage());
            export.end(new ExportState.Failed(e.getMessage()));
        } catch (RuntimeException | Error e) {
            LOG.error("Export {} failed", export.id(), e);
            export.end(new ExportState.Failed("The export failed"));
        } finally {
            lease.close();
        }
    }

    /** Passes the progress on to the export and runs {@link #afterRow} after each row. */
    private final class RowHook implements ExportListener {

        private final Export export;

        RowHook(Export export) {
            this.export = export;
        }

        @Override
        public void rowsDone(TableName table, long rows) {
            export.rowsDone(table, rows);
            afterRow.run();
        }

        @Override
        public void tableDone(TableName table) {
            export.tableDone(table);
        }

        @Override
        public boolean cancelRequested() {
            return export.cancelRequested();
        }
    }
}
