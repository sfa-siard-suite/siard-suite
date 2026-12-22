package ch.admin.bar.siardsuite.localwebapp.log;

import org.junit.jupiter.api.Test;

import java.util.logging.Level;
import java.util.logging.LogRecord;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The launch line stays out of the log file, everything else goes in. */
class ConsoleOnlyFilterTest {

    private final ConsoleOnlyFilter filter = new ConsoleOnlyFilter();

    @Test
    void launchLineIsRejected() {
        assertFalse(filter.isLoggable(record(ConsoleOnlyFilter.LAUNCH_URL_LOGGER)));
    }

    @Test
    void otherLinesPass() {
        assertTrue(filter.isLoggable(record("io.quarkus")));
        assertTrue(filter.isLoggable(record("ch.admin.bar.siardsuite.localwebapp.agent.BrowserLauncher")));
    }

    private static LogRecord record(String logger) {
        LogRecord record = new LogRecord(Level.INFO, "line");
        record.setLoggerName(logger);
        return record;
    }
}
