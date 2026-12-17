package ch.admin.bar.siardsuite.localwebapp.log;

import ch.admin.bar.siardsuite.localwebapp.agent.LaunchUrlLogger;
import io.quarkus.logging.LoggingFilter;

import java.util.logging.Filter;
import java.util.logging.LogRecord;

/**
 * Keeps the launch URL out of the log file (add-local-web-log-file design D2): its token opens a
 * session, so only the console shows it. Linked to the file handler by
 * {@code quarkus.log.file.filter}.
 */
@LoggingFilter(name = "console-only")
public final class ConsoleOnlyFilter implements Filter {

    static final String LAUNCH_URL_LOGGER = LaunchUrlLogger.class.getName();

    @Override
    public boolean isLoggable(LogRecord record) {
        return !LAUNCH_URL_LOGGER.equals(record.getLoggerName());
    }
}
