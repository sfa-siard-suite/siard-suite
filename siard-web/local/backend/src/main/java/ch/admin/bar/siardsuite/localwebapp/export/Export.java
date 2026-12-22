package ch.admin.bar.siardsuite.localwebapp.export;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

import ch.admin.bar.siard2.api.export.ExportListener;
import ch.admin.bar.siard2.api.export.TableExport.TableName;

/**
 * One export job: its state, the subscribers of its event stream and its cancel flag (design D8, D9). Progress is
 * sent on whole-percent and table changes only. All state changes go through this object's lock.
 */
public final class Export implements ExportListener {

    private final String id;
    private final String archiveId;
    private final Map<TableName, Long> rowsByTable;
    private final long rowsTotal;
    private final List<Consumer<ExportState>> subscribers = new ArrayList<>();
    private final CountDownLatch ended = new CountDownLatch(1);
    private ExportState state;
    private long rowsOfDoneTables;
    private int tablesDone;
    private boolean cancelRequested;

    /** @param rowsByTable the selected tables in export order with their number of rows */
    Export(String id, String archiveId, Map<TableName, Long> rowsByTable) {
        this.id = id;
        this.archiveId = archiveId;
        this.rowsByTable = rowsByTable;
        this.rowsTotal = rowsByTable.values().stream().mapToLong(Long::longValue).sum();
        this.state = running(0, rowsByTable.keySet().iterator().next());
    }

    public String id() {
        return id;
    }

    String archiveId() {
        return archiveId;
    }

    public synchronized ExportState state() {
        return state;
    }

    /** Sends the current state, then every change until a final state, which ends the subscription. */
    public synchronized void subscribe(Consumer<ExportState> subscriber) {
        subscriber.accept(state);
        if (!state.isFinal()) {
            subscribers.add(subscriber);
        }
    }

    public synchronized void unsubscribe(Consumer<ExportState> subscriber) {
        subscribers.remove(subscriber);
    }

    @Override
    public synchronized void rowsDone(TableName table, long rows) {
        if (state instanceof ExportState.Running) {
            ExportState next = running(rowsOfDoneTables + rows, table);
            if (!next.equals(state)) {
                set(next);
            }
        }
    }

    @Override
    public synchronized void tableDone(TableName table) {
        rowsOfDoneTables += rowsByTable.getOrDefault(table, 0L);
        tablesDone++;
        List<TableName> names = List.copyOf(rowsByTable.keySet());
        TableName current = tablesDone < names.size() ? names.get(tablesDone) : table;
        set(running(rowsOfDoneTables, current));
    }

    @Override
    public synchronized boolean cancelRequested() {
        return cancelRequested;
    }

    /** Asks a running export to stop; it becomes {@link ExportState.Cancelled} once its files are deleted. */
    synchronized void cancel() {
        if (!state.isFinal()) {
            cancelRequested = true;
        }
    }

    synchronized boolean running() {
        return !state.isFinal();
    }

    synchronized void end(ExportState finalState) {
        if (!state.isFinal()) {
            set(finalState);
        }
        ended.countDown();
    }

    /** Waits until the job has ended, its files written or deleted; false if it did not within the timeout. */
    boolean awaitEnd(long millis) throws InterruptedException {
        return ended.await(millis, TimeUnit.MILLISECONDS);
    }

    private ExportState running(long rowsDone, TableName table) {
        int percent = rowsTotal == 0 ? 0 : (int) Math.min(100, rowsDone * 100 / rowsTotal);
        return new ExportState.Running(percent, table.table(), tablesDone, rowsByTable.size());
    }

    private void set(ExportState next) {
        state = next;
        List.copyOf(subscribers).forEach(subscriber -> subscriber.accept(next));
        if (next.isFinal()) {
            subscribers.clear();
        }
    }
}
