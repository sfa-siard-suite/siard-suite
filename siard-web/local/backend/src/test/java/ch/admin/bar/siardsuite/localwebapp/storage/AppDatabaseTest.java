package ch.admin.bar.siardsuite.localwebapp.storage;

import ch.admin.bar.siardsuite.localwebapp.connections.SavedConnection;
import ch.admin.bar.siardsuite.localwebapp.connections.SqliteConnectionStore;
import ch.admin.bar.siardsuite.localwebapp.recent.SqliteRecentFileStore;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec scenario "Existing database without the recent-files table". */
class AppDatabaseTest {

    @TempDir
    Path tempDir;

    @Test
    void databaseWithOnlySavedConnectionsGainsRecentFilesAndKeepsConnections() throws SQLException {
        Path file = tempDir.resolve("siard-suite.db");
        // the schema and a row as written by the version that stored only saved connections
        try (Connection old = DriverManager.getConnection("jdbc:sqlite:" + file);
             Statement statement = old.createStatement()) {
            statement.execute("""
                    CREATE TABLE saved_connections (
                        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, dbms_id TEXT NOT NULL,
                        host TEXT, port TEXT, db_name TEXT, user_name TEXT, options TEXT, file TEXT,
                        created_at TEXT NOT NULL, updated_at TEXT NOT NULL)""");
            statement.execute("INSERT INTO saved_connections (name, dbms_id, host, port, db_name, user_name,"
                    + " created_at, updated_at) VALUES ('Archive A', 'postgresql', 'h', '5432', 'd', 'u',"
                    + " '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')");
        }

        AppDatabase database = new AppDatabase(file);
        try {
            assertTrue(new SqliteRecentFileStore(database, Clock.systemUTC()).list().isEmpty());
            List<SavedConnection> connections = new SqliteConnectionStore(database, Clock.systemUTC()).list();
            assertEquals(1, connections.size());
            assertEquals("Archive A", connections.get(0).name());
            assertEquals("postgresql", connections.get(0).dbmsId());
        } finally {
            // Windows cannot delete the temp folder while the database file is open
            database.close();
        }
    }
}
