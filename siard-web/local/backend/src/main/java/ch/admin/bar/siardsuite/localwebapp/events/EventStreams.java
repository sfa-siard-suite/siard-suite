package ch.admin.bar.siardsuite.localwebapp.events;

import ch.admin.bar.siardsuite.localwebapp.agent.Presence;
import ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunSummary;
import ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRuns;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.vertx.core.Vertx;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.sse.OutboundSseEvent;
import jakarta.ws.rs.sse.Sse;
import jakarta.ws.rs.sse.SseBroadcaster;
import jakarta.ws.rs.sse.SseEventSink;

import java.time.Duration;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * The open {@code /api/events} streams (design D5): sends {@code connected} and the current archive
 * run first, then each change of the run and a keep-alive comment every 15 s, and reports each
 * stream's close to {@link Presence} once, whether the client disconnected or a write failed.
 */
@ApplicationScoped
public class EventStreams {

    static final Duration KEEP_ALIVE_INTERVAL = Duration.ofSeconds(15);

    @Inject
    Vertx vertx;

    @Inject
    ObjectMapper objectMapper;

    @Inject
    Presence presence;

    @Inject
    ArchiveRuns archiveRuns;

    private final Set<SseEventSink> open = ConcurrentHashMap.newKeySet();
    private Sse sse;
    private SseBroadcaster broadcaster;
    private Long keepAliveTimer;
    // changed and sent under this object's lock, so a new stream misses no change and gets none twice
    private ArchiveRunEvent archiveRun = new ArchiveRunEvent(null);

    @PostConstruct
    void followArchiveRuns() {
        archiveRuns.subscribe(this::archiveRunChanged);
    }

    public synchronized void open(SseEventSink sink, Sse sse) {
        if (broadcaster == null) {
            this.sse = sse;
            broadcaster = sse.newBroadcaster();
            broadcaster.onClose(this::closed);
            broadcaster.onError((closedSink, error) -> closed(closedSink));
            keepAliveTimer = vertx.setPeriodic(KEEP_ALIVE_INTERVAL.toMillis(), id -> keepAlive());
        }
        open.add(sink);
        presence.streamOpened();
        // Registered before anything is sent: from here on, a close reaches closed() through the
        // broadcaster, at the latest with the next keep-alive. The sink's own close handler is only
        // installed after this method returns, so a stream that is already gone, or fails while
        // sending connected, is counted out here; otherwise the window would stay counted and the
        // agent would never exit.
        broadcaster.register(sink);
        if (sink.isClosed()) {
            closed(sink);
            return;
        }
        try {
            send(sink, new ConnectedEvent());
            send(sink, archiveRun);
        } catch (IllegalStateException alreadyClosed) {
            closed(sink);
        }
    }

    @PreDestroy
    synchronized void stop() {
        if (keepAliveTimer != null) {
            vertx.cancelTimer(keepAliveTimer);
        }
    }

    private void send(SseEventSink sink, AgentEvent event) {
        sink.send(event(event)).whenComplete((ignored, error) -> {
            if (error != null) {
                closed(sink);
            }
        });
    }

    private synchronized void archiveRunChanged(ArchiveRunSummary run) {
        archiveRun = new ArchiveRunEvent(run);
        if (broadcaster != null) {
            broadcaster.broadcast(event(archiveRun));
        }
    }

    private synchronized void keepAlive() {
        broadcaster.broadcast(sse.newEventBuilder().comment("keep-alive").build());
    }

    private void closed(SseEventSink sink) {
        if (open.remove(sink)) {
            presence.streamClosed();
        }
    }

    // the type is written by Jackson from AgentEvent's annotations; data is sent as plain
    // text so no non-standard content-type field ends up in the stream
    private OutboundSseEvent event(AgentEvent event) {
        try {
            return sse.newEventBuilder().data(objectMapper.writerFor(AgentEvent.class).writeValueAsString(event)).build();
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("cannot serialise " + event, e);
        }
    }
}
