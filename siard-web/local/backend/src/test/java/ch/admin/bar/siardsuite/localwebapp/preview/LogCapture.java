package ch.admin.bar.siardsuite.localwebapp.preview;

import org.jboss.logmanager.ExtLogRecord;

import java.io.PrintWriter;
import java.io.StringWriter;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.logging.Handler;
import java.util.logging.LogRecord;
import java.util.logging.Logger;

/** Collects every log entry of the agent, formatted and with its stack trace, between start and stop. */
public final class LogCapture extends Handler {

    private final List<String> entries = new CopyOnWriteArrayList<>();

    public void start() {
        Logger.getLogger("").addHandler(this);
    }

    public void stop() {
        Logger.getLogger("").removeHandler(this);
    }

    public List<String> entries() {
        return entries;
    }

    @Override
    public void publish(LogRecord entry) {
        String message = entry instanceof ExtLogRecord ext ? ext.getFormattedMessage() : entry.getMessage();
        StringWriter thrown = new StringWriter();
        if (entry.getThrown() != null) {
            entry.getThrown().printStackTrace(new PrintWriter(thrown));
        }
        entries.add(message + " " + thrown);
    }

    @Override
    public void flush() {
    }

    @Override
    public void close() {
    }
}
