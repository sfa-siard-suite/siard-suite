package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.cmd.TableListener;
import ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunDto.TableRecords;
import ch.enterag.utils.background.Progress;

import java.nio.file.Path;
import java.util.List;

/** One archive run: its request, its state and its cancel flag. All changes go through this object's lock. */
public final class ArchiveRun implements Progress, TableListener {

    private final String id;
    private final String dbName;
    private final ArchiveRunRequest request;
    private final Path target; // where the siard file should be created
    private ArchiveRunState state;
    private List<TableRecords> tables = List.of();
    private boolean cancelRequested;
    private boolean seen;

    ArchiveRun(String id, String dbName, ArchiveRunRequest request, Path target) {
        this.id = id;
        this.dbName = dbName;
        this.request = request;
        this.target = target;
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

    Path target() {
        return target;
    }

    boolean isFull() {
        return ArchiveRunRequest.FULL.equals(request.kind());
    }

    synchronized ArchiveRunState state() {
        return state;
    }

    synchronized ArchiveRunDto toDto() {
        return new ArchiveRunDto(id, request.previewId(), dbName, request.kind(), target.toString(),
                target.toString(), request.metadata(), request.storeLobsExternally(), request.lobFolder(),
                request.viewsAsTables(), seen, state, tables);
    }

    synchronized void readingRecords() {
        state = phase(ArchiveRunState.RECORDS);
    }

    @Override
    public synchronized void notifyProgress(int percent) {
        if (state instanceof ArchiveRunState.Running running && percent > running.percent()) {
            state = new ArchiveRunState.Running(running.phase(), Math.min(percent, 100), running.schema(),
                    running.table(), running.tablesDone(), running.tablesTotal(), running.cancelling());
        }
    }

    @Override
    public synchronized void tableStarted(Table table, int position, int tablesTotal) {
        if (state instanceof ArchiveRunState.Running running) {
            state = new ArchiveRunState.Running(running.phase(), running.percent(),
                    table.getMetaTable().getParentMetaSchema().getName(), table.getMetaTable().getName(),
                    position - 1, tablesTotal, running.cancelling());
        }
    }

    @Override
    public synchronized boolean cancelRequested() {
        return cancelRequested;
    }

    /** Asks a running run to stop; it is {@link ArchiveRunState.Cancelled} once its files are deleted. */
    synchronized void cancel() {
        if (state instanceof ArchiveRunState.Running running) {
            cancelRequested = true;
            state = new ArchiveRunState.Running(running.phase(), running.percent(), running.schema(),
                    running.table(), running.tablesDone(), running.tablesTotal(), true);
        }
    }

    synchronized void seen() {
        seen = true;
    }

    /** @param tables the records per table of a full run, null for a metadata run */
    synchronized void done(List<TableRecords> tables) {
        if (tables == null) {
            state = new ArchiveRunState.Done(null);
        } else {
            this.tables = List.copyOf(tables);
            state = new ArchiveRunState.Done(tables.stream().mapToLong(TableRecords::records).sum());
        }
    }

    synchronized void failed(String problem) {
        if (state instanceof ArchiveRunState.Running running) {
            state = new ArchiveRunState.Failed(problem, running.schema(), running.table());
        }
    }

    synchronized void cancelled() {
        state = new ArchiveRunState.Cancelled();
    }

    private ArchiveRunState phase(String phase) {
        return new ArchiveRunState.Running(phase, 0, null, null, 0, 0, cancelRequested);
    }
}
