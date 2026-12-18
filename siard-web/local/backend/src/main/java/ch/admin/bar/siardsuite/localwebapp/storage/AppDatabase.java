package ch.admin.bar.siardsuite.localwebapp.storage;

import ch.admin.bar.siardsuite.localwebapp.connections.ConnectionPaths;
import io.quarkus.runtime.StartupEvent;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.event.Observes;
import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.Optional;

/**
 * The agent's single SQLite file, shared by the saved-connection, recent-file and settings stores
 * (add-recent-files design D1): one lazily opened connection is enough for a local single-writer
 * app, and a database that cannot be opened fails the request instead of keeping the agent down.
 * Stores synchronise on this bean around every use of {@link #connection()}.
 * <p>
 * The file defaults to the per-OS application-data directory ({@link ConnectionPaths});
 * {@code siard.agent.db} overrides it, which the tests use for a temp-dir database.
 */
@Singleton
public class AppDatabase {

    private static final Logger LOG = LoggerFactory.getLogger(AppDatabase.class);

    // DriverManager's service loading races with the first connection in tests; registering the
    // driver explicitly makes "jdbc:sqlite:" resolvable deterministically
    static {
        try {
            Class.forName("org.sqlite.JDBC");
        } catch (ClassNotFoundException e) {
            throw new ExceptionInInitializerError(e);
        }
    }

    // IF NOT EXISTS: an existing file gains tables added by later versions and keeps its data
    private static final List<String> SCHEMA = List.of(
            """
            CREATE TABLE IF NOT EXISTS saved_connections (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                name        TEXT NOT NULL UNIQUE,
                dbms_id     TEXT NOT NULL,
                host        TEXT,
                port        TEXT,
                db_name     TEXT,
                user_name   TEXT,
                options     TEXT,
                file        TEXT,
                created_at  TEXT NOT NULL,
                updated_at  TEXT NOT NULL
            )""",
            """
            CREATE TABLE IF NOT EXISTS recent_files (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                path        TEXT NOT NULL UNIQUE,
                opened_at   TEXT NOT NULL
            )""",
            """
            CREATE TABLE IF NOT EXISTS settings (
                key         TEXT PRIMARY KEY,
                value       TEXT NOT NULL
            )""");

    private final Path databaseFile;
    private Connection connection;

    @Inject
    public AppDatabase(@ConfigProperty(name = "siard.agent.db") Optional<String> databaseOverride) {
        this(databaseOverride.map(Path::of).orElseGet(AppDatabase::defaultDatabaseFile));
    }

    /** Visible for tests: a database on an explicit file. */
    public AppDatabase(Path databaseFile) {
        this.databaseFile = databaseFile.toAbsolutePath().normalize();
    }

    private static Path defaultDatabaseFile() {
        return ConnectionPaths.databaseFile(
                System.getProperty("os.name"),
                System.getenv(),
                Path.of(System.getProperty("user.home")));
    }

    /** Opens the database and creates the schema at startup; failures are logged, not fatal. */
    void initialize(@Observes StartupEvent event) {
        synchronized (this) {
            try {
                connection();
            } catch (SQLException e) {
                LOG.error("Could not initialize the database at {}", databaseFile, e);
            }
        }
    }

    /** Closes the connection; the next use opens it again. Public so tests can release the file (Windows). */
    @PreDestroy
    public void close() {
        synchronized (this) {
            closeQuietly(connection);
            connection = null;
        }
    }

    /**
     * The lazily opened connection; the first call creates the directory, file and schema. The
     * field is only set once schema and permissions are in place, so a failed open is retried.
     * Callers must hold this object's lock while they use the connection.
     */
    public Connection connection() throws SQLException {
        if (connection == null || isClosed()) {
            Connection opened = null;
            try {
                Path directory = databaseFile.getParent();
                if (directory != null) {
                    ConnectionPaths.createUserOnlyDirectory(directory);
                }
                opened = DriverManager.getConnection("jdbc:sqlite:" + databaseFile);
                try (Statement statement = opened.createStatement()) {
                    for (String table : SCHEMA) {
                        statement.execute(table);
                    }
                }
                ConnectionPaths.restrictFileToOwner(databaseFile);
                connection = opened;
            } catch (SQLException | IOException e) {
                closeQuietly(opened);
                throw new SQLException("Could not open the database at " + databaseFile, e);
            }
        }
        return connection;
    }

    private boolean isClosed() {
        try {
            return connection.isClosed();
        } catch (SQLException e) {
            return true;
        }
    }

    private static void closeQuietly(Connection toClose) {
        if (toClose != null) {
            try {
                toClose.close();
            } catch (SQLException e) {
                LOG.debug("Could not close the database", e);
            }
        }
    }
}
