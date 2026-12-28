package ch.admin.bar.siardsuite.localwebapp.preview;

import ch.enterag.utils.background.Progress;

import java.sql.Connection;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/**
 * One database preview: its state, the subscribers of its event stream and, while loading, the
 * connection a cancel closes. All state changes go through this object's lock.
 */
public final class Preview implements Progress {

    private final String id;
    private final List<Consumer<PreviewState>> subscribers = new ArrayList<>();
    private PreviewState state = new PreviewState.Loading(0);
    private Connection connection;

    Preview(String id) {
        this.id = id;
    }

    public String id() {
        return id;
    }

    public synchronized PreviewState state() {
        return state;
    }

    /** Sends the current state, then every change until a final state, which ends the subscription. */
    public synchronized void subscribe(Consumer<PreviewState> subscriber) {
        subscriber.accept(state);
        if (!state.isFinal()) {
            subscribers.add(subscriber);
        }
    }

    public synchronized void unsubscribe(Consumer<PreviewState> subscriber) {
        subscribers.remove(subscriber);
    }

    @Override
    public synchronized boolean cancelRequested() {
        return state instanceof PreviewState.Cancelled;
    }

    @Override
    public synchronized void notifyProgress(int percent) {
        if (state instanceof PreviewState.Loading loading && percent > loading.percent()) {
            set(new PreviewState.Loading(Math.min(percent, 100)));
        }
    }

    synchronized void connected(Connection opened) {
        connection = opened;
        if (cancelRequested()) {
            Releases.close(opened);
        }
    }

    synchronized Connection connection() {
        return connection;
    }

    /** Cancels a loading preview and closes its connection; returns the state before. */
    synchronized PreviewState cancel() {
        PreviewState before = state;
        if (before instanceof PreviewState.Loading) {
            set(new PreviewState.Cancelled());
            // makes a running metadata query fail, so the job ends soon
            Releases.close(connection);
        }
        return before;
    }

    synchronized void fail(String problem) {
        if (state instanceof PreviewState.Loading) {
            set(new PreviewState.Failed(problem));
        }
    }

    /** Whether the preview became ready; false if it was cancelled meanwhile. */
    synchronized boolean ready(String archiveId) {
        if (state instanceof PreviewState.Loading) {
            set(new PreviewState.Ready(archiveId));
            return true;
        }
        return false;
    }

    private void set(PreviewState next) {
        state = next;
        List.copyOf(subscribers).forEach(subscriber -> subscriber.accept(next));
        if (next.isFinal()) {
            subscribers.clear();
        }
    }
}
