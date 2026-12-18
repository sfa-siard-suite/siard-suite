package ch.admin.bar.siardsuite.localwebapp.settings;

import ch.admin.bar.siardsuite.localwebapp.storage.AppDatabase;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Optional;

/** {@link SettingsStore} as key-value rows in the agent's shared SQLite database (design D1). */
@ApplicationScoped
public class SqliteSettingsStore implements SettingsStore {

    private static final String LANGUAGE = "language";

    private final AppDatabase database;

    @Inject
    public SqliteSettingsStore(AppDatabase database) {
        this.database = database;
    }

    @Override
    public Optional<String> language() {
        synchronized (database) {
            try (PreparedStatement statement = database.connection().prepareStatement(
                    "SELECT value FROM settings WHERE key = ?")) {
                statement.setString(1, LANGUAGE);
                try (ResultSet rows = statement.executeQuery()) {
                    return rows.next() ? Optional.of(rows.getString("value")) : Optional.empty();
                }
            } catch (SQLException e) {
                throw new SettingsStoreException("Could not read the settings", e);
            }
        }
    }

    @Override
    public void setLanguage(String language) {
        synchronized (database) {
            try (PreparedStatement statement = database.connection().prepareStatement(
                    "INSERT INTO settings (key, value) VALUES (?, ?)"
                            + " ON CONFLICT(key) DO UPDATE SET value = excluded.value")) {
                statement.setString(1, LANGUAGE);
                statement.setString(2, language);
                statement.executeUpdate();
            } catch (SQLException e) {
                throw new SettingsStoreException("Could not store the settings", e);
            }
        }
    }
}
