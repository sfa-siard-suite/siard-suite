package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.cmd.TableListener;
import ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunDto.TableRecords;
import ch.enterag.utils.background.Progress;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

/**
 * One archive run: its request, its state, its cancel flag and, while it reads the database, the connection that a
 * cancel may close. All changes go through this object's lock and are told to the listener in their order.
 */
public final class ArchiveRun implements Progress, TableListener {

    private static final Logger LOG = LoggerFactory.getLogger(ArchiveRun.class);

    private final String id;
    private final String dbName;
    private final ArchiveRunRequest request;
    private final Path targetSiardFile; // where the siard file should be created
    private Path writtenSiardFile; // where it is created; differs if the target could not be replaced
    private Path writtenLobFolder;
    private ArchiveRunState state;
    private List<TableRecords> tables = List.of();
    private boolean cancelRequested;
    private boolean seen;
    private Connection connection;
    private boolean connectionClosed;
    private final Consumer<ArchiveRunSummary> listener;
    private final CountDownLatch ended = new CountDownLatch(1);

    /** @param listener told the run after each change, under this object's lock */
    ArchiveRun(String id, String dbName, ArchiveRunRequest request, Path targetSiardFile, Connection connection,
               Consumer<ArchiveRunSummary> listener) {
        this.id = id;
        this.dbName = dbName;
        this.request = request;
        this.targetSiardFile = targetSiardFile;
        this.writtenSiardFile = targetSiardFile;
        // a metadata run does not read the database
        this.connection = isFull() ? connection : null;
        this.listener = listener;
        this.state = phase(isFull() ? ArchiveRunState.STRUCTURE : ArchiveRunState.SAVING);
    }

    public String id() {
        return id;
    }

    String dbName() {
        return dbName;
    }

    ArchiveRunRequest request() {
        return request;
    }

    boolean isFull() {
        return ArchiveRunRequest.FULL.equals(request.kind());
    }

    synchronized ArchiveRunState state() {
        return state;
    }

    /** The table that is being read, for the log; null if there is none. */
    synchronized String currentTable() {
        return state instanceof ArchiveRunState.Running running && running.table() != null
                ? running.schema() + "." + running.table() : null;
    }

    synchronized ArchiveRunDto toDto() {
        return new ArchiveRunDto(id, request.previewId(), dbName, request.kind(), targetSiardFile.toString(),
                writtenSiardFile.toString(), request.metadata(), request.storeLobsExternally(),
                request.lobParentFolder(), request.viewsAsTables(), seen, state, tables,
                writtenLobFolder == null ? null : writtenLobFolder.toString());
    }

    /** Tells the listener the run as it is now. */
    synchronized void publish() {
        listener.accept(new ArchiveRunSummary(id, dbName, request.kind(), writtenSiardFile.toString(), seen, state));
    }

    synchronized void readingRecords() {
        set(phase(ArchiveRunState.RECORDS));
    }

    /** A failure from here on belongs to none of the tables. */
    @Override
    public synchronized void tablesFinished() {
        if (state instanceof ArchiveRunState.Running running) {
            set(new ArchiveRunState.Running(running.phase(), 100, null, null, running.tablesTotal(),
                    running.tablesTotal(), running.cancelling()));
        }
    }

    @Override
    public synchronized void notifyProgress(int percent) {
        if (state instanceof ArchiveRunState.Running running && percent > running.percent()) {
            set(new ArchiveRunState.Running(running.phase(), Math.min(percent, 100), running.schema(),
                    running.table(), running.tablesDone(), running.tablesTotal(), running.cancelling()));
        }
    }

    @Override
    public synchronized void tableStarted(Table table, int position, int tablesTotal) {
        if (state instanceof ArchiveRunState.Running running) {
            set(new ArchiveRunState.Running(running.phase(), running.percent(),
                    table.getMetaTable().getParentMetaSchema().getName(), table.getMetaTable().getName(),
                    position - 1, tablesTotal, running.cancelling()));
        }
    }

    @Override
    public synchronized boolean cancelRequested() {
        return cancelRequested;
    }

    /**
     * Asks a running run to stop; it is {@link ArchiveRunState.Cancelled} once its files are deleted.
     *
     * @return whether this is the first request to a running run
     */
    synchronized boolean cancel() {
        if (cancelRequested || !(state instanceof ArchiveRunState.Running running)) {
            return false;
        }
        cancelRequested = true;
        set(new ArchiveRunState.Running(running.phase(), running.percent(), running.schema(),
                running.table(), running.tablesDone(), running.tablesTotal(), true));
        return true;
    }

    /** Waits until the run has ended; false if it has not within {@code timeout}. */
    boolean awaitEnd(Duration timeout) throws InterruptedException {
        return ended.await(timeout.toMillis(), TimeUnit.MILLISECONDS);
    }

    /** Closes the connection if the run still uses it, which ends a query that is running. */
    synchronized void closeConnection() {
        if (connection == null) {
            return;
        }
        try {
            // unlike close, abort does not wait for the query
            connection.abort(Runnable::run);
        } catch (SQLException | RuntimeException notSupported) {
            try {
                connection.close();
            } catch (SQLException | RuntimeException e) {
                // the class only: a driver message may echo connection properties
                LOG.warn("The connection of a cancelled archive run could not be closed ({})", e.getClass().getName());
            }
        }
        connection = null;
        connectionClosed = true;
    }

    /** A cancel closes the connection to end a query; writing and deleting files does not need that. */
    @Override
    public synchronized void readingEnded() {
        connection = null;
    }

    /**
     * To be called when the run no longer uses the connection: from then on, a cancel cannot close it.
     *
     * @return false if it was closed before
     */
    synchronized boolean releaseConnection() {
        connection = null;
        return !connectionClosed;
    }

    synchronized void seen() {
        if (!seen) {
            seen = true;
            publish();
        }
    }

    /** @param tables the records per table of a full run, null for a metadata run */
    synchronized void done(List<TableRecords> tables, ArchiveFiles.Saved saved) {
        writtenSiardFile = saved.siardFile();
        writtenLobFolder = saved.lobFolder();
        if (tables == null) {
            end(new ArchiveRunState.Done(null));
        } else {
            this.tables = List.copyOf(tables);
            end(new ArchiveRunState.Done(tables.stream().mapToLong(TableRecords::records).sum()));
        }
    }

    synchronized void failed(String problem) {
        if (state instanceof ArchiveRunState.Running running) {
            end(new ArchiveRunState.Failed(problem, running.schema(), running.table()));
        }
    }

    synchronized void cancelled() {
        end(new ArchiveRunState.Cancelled());
    }

    private void end(ArchiveRunState last) {
        set(last);
        ended.countDown();
    }

    private void set(ArchiveRunState next) {
        state = next;
        publish();
    }

    private ArchiveRunState phase(String phase) {
        return new ArchiveRunState.Running(phase, 0, null, null, 0, 0, cancelRequested);
    }
}
