package ch.admin.bar.siardsuite.localwebapp.settings;

import ch.admin.bar.siardsuite.localwebapp.storage.AppDatabase;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** {@link SqliteSettingsStore} against a temp-dir database. */
class SqliteSettingsStoreTest {

    @TempDir
    Path tempDir;

    // Windows cannot delete the temp folder while a database file in it is open
    private final List<AppDatabase> databases = new ArrayList<>();

    @AfterEach
    void closeDatabases() {
        databases.forEach(AppDatabase::close);
    }

    private SqliteSettingsStore store(Path file) {
        AppDatabase database = new AppDatabase(file);
        databases.add(database);
        return new SqliteSettingsStore(database);
    }

    @Test
    void nothingStoredReadsEmpty() {
        assertEquals(Optional.empty(), store(tempDir.resolve("siard-suite.db")).language());
    }

    @Test
    void secondWriteReplacesTheFirst() {
        SqliteSettingsStore store = store(tempDir.resolve("siard-suite.db"));
        store.setLanguage("fr");
        store.setLanguage("it");

        assertEquals(Optional.of("it"), store.language());
    }

    @Test
    void existingDatabaseWithoutTheTableGainsIt() throws Exception {
        Path file = tempDir.resolve("siard-suite.db");
        // a database of an earlier version: only the older tables
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + file);
             Statement statement = connection.createStatement()) {
            statement.execute("CREATE TABLE recent_files (id INTEGER PRIMARY KEY, path TEXT, opened_at TEXT)");
        }

        SqliteSettingsStore store = store(file);
        store.setLanguage("de");

        assertEquals(Optional.of("de"), store.language());
    }
}
