package ch.admin.bar.siardsuite.localwebapp.log;

import ch.admin.bar.siardsuite.localwebapp.connections.ConnectionPaths;
import org.eclipse.microprofile.config.spi.ConfigSource;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.Set;

/**
 * Provides {@code quarkus.log.file.path}: this run's own file in the {@code logs} folder of the
 * application-data folder (add-local-web-log-file design D1). The folder is
 * {@code siard.agent.log-directory} (system property) or {@code SIARD_AGENT_LOG_DIRECTORY} if
 * set. The folders are created owner-only before the log handler would create them with default
 * permissions. A low ordinal, so {@code application.properties} (the tests) can override it.
 */
public class LogFileConfigSource implements ConfigSource {

    static final String PATH_PROPERTY = "quarkus.log.file.path";
    static final String DIRECTORY_PROPERTY = "siard.agent.log-directory";
    static final String DIRECTORY_ENV = "SIARD_AGENT_LOG_DIRECTORY";
    static final String LOGS_DIRECTORY = "logs";
    static final String PREFIX = "siard-suite-local-";
    private static final DateTimeFormatter START_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH-mm-ss");

    // computed once per JVM: every lookup must name the same file
    private static volatile String path;

    @Override
    public Set<String> getPropertyNames() {
        return Set.of(PATH_PROPERTY);
    }

    @Override
    public String getValue(String propertyName) {
        if (!PATH_PROPERTY.equals(propertyName)) {
            return null;
        }
        if (path == null) {
            synchronized (LogFileConfigSource.class) {
                if (path == null) {
                    path = createLogFilePath(System.getProperties(), System.getenv(), LocalDateTime.now(),
                            ProcessHandle.current().pid()).toString();
                }
            }
        }
        return path;
    }

    @Override
    public String getName() {
        return "siard-log-file";
    }

    @Override
    public int getOrdinal() {
        return 50;
    }

    /** The run's log file; creates its folders owner-only where POSIX applies. */
    static Path createLogFilePath(Map<Object, Object> properties, Map<String, String> environment,
            LocalDateTime start, long pid) {
        Path directory = logDirectory(properties, environment);
        try {
            if (directory.getParent() != null) {
                ConnectionPaths.createUserOnlyDirectory(directory.getParent());
            }
            ConnectionPaths.createUserOnlyDirectory(directory);
        } catch (IOException e) {
            throw new UncheckedIOException("Could not create the log folder " + directory, e);
        }
        return directory.resolve(PREFIX + START_TIME.format(start) + "-" + pid + ".log");
    }

    private static Path logDirectory(Map<Object, Object> properties, Map<String, String> environment) {
        Object configured = properties.get(DIRECTORY_PROPERTY);
        if (configured instanceof String value && !value.isBlank()) {
            return Path.of(value).toAbsolutePath().normalize();
        }
        String fromEnvironment = environment.get(DIRECTORY_ENV);
        if (fromEnvironment != null && !fromEnvironment.isBlank()) {
            return Path.of(fromEnvironment).toAbsolutePath().normalize();
        }
        return ConnectionPaths.appDataDirectory(System.getProperty("os.name"), environment,
                Path.of(System.getProperty("user.home"))).resolve(LOGS_DIRECTORY);
    }
}
