package ch.admin.bar.siardsuite.localwebapp.recent;

import ch.admin.bar.siardsuite.localwebapp.storage.AppDatabase;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

import java.nio.file.Path;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/** {@link RecentFileStore} on the agent's shared SQLite database (add-recent-files design D2). */
@ApplicationScoped
public class SqliteRecentFileStore implements RecentFileStore {

    private final AppDatabase database;
    private final Clock clock;

    @Inject
    public SqliteRecentFileStore(AppDatabase database, Clock clock) {
        this.database = database;
        this.clock = clock;
    }

    @Override
    public void record(Path file) {
        synchronized (database) {
            // the upsert keeps the id stable when a file is opened again
            try (PreparedStatement statement = database.connection().prepareStatement(
                    "INSERT INTO recent_files (path, opened_at) VALUES (?, ?)"
                            + " ON CONFLICT(path) DO UPDATE SET opened_at = excluded.opened_at")) {
                statement.setString(1, file.toString());
                statement.setString(2, clock.instant().toString());
                statement.executeUpdate();
            } catch (SQLException e) {
                throw new RecentFileStoreException("Could not record the recent file", e);
            }
        }
    }

    @Override
    public List<RecentFile> list() {
        synchronized (database) {
            // the id breaks ties between equal timestamps
            try (PreparedStatement statement = database.connection().prepareStatement(
                    "SELECT id, path, opened_at FROM recent_files ORDER BY opened_at DESC, id DESC");
                 ResultSet rows = statement.executeQuery()) {

                List<RecentFile> files = new ArrayList<>();
                while (rows.next()) {
                    Path path = Path.of(rows.getString("path"));
                    Path folder = path.getParent();
                    files.add(new RecentFile(
                            rows.getLong("id"),
                            path.toString(),
                            path.getFileName() == null ? path.toString() : path.getFileName().toString(),
                            folder == null ? null : folder.toString(),
                            Instant.parse(rows.getString("opened_at"))));
                }
                return files;
            } catch (SQLException e) {
                throw new RecentFileStoreException("Could not list the recent files", e);
            }
        }
    }

    @Override
    public boolean delete(long id) {
        synchronized (database) {
            try (PreparedStatement statement = database.connection().prepareStatement(
                    "DELETE FROM recent_files WHERE id = ?")) {
                statement.setLong(1, id);
                return statement.executeUpdate() > 0;
            } catch (SQLException e) {
                throw new RecentFileStoreException("Could not remove the recent file", e);
            }
        }
    }
}
