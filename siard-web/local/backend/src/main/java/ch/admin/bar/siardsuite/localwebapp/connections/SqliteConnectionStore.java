package ch.admin.bar.siardsuite.localwebapp.connections;

import ch.admin.bar.siardsuite.localwebapp.storage.AppDatabase;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.sqlite.SQLiteErrorCode;
import org.sqlite.SQLiteException;

import java.nio.file.Path;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * {@link ConnectionStore} on the agent's shared SQLite database ({@link AppDatabase}); every use of
 * its connection holds the database's lock, so both stores share one single-writer connection.
 */
@ApplicationScoped
public class SqliteConnectionStore implements ConnectionStore {

    private static final String COLUMNS =
            "id, name, dbms_id, host, port, db_name, user_name, options, file, created_at, updated_at";

    private final AppDatabase database;
    private final Clock clock;

    @Inject
    public SqliteConnectionStore(AppDatabase database, Clock clock) {
        this.database = database;
        this.clock = clock;
    }

    /** Visible for tests: a store on an explicit database file. */
    public SqliteConnectionStore(Path databaseFile, Clock clock) {
        this(new AppDatabase(databaseFile), clock);
    }

    @Override
    public List<SavedConnection> list() {
        synchronized (database) {
            try (PreparedStatement statement = database.connection().prepareStatement(
                    "SELECT " + COLUMNS + " FROM saved_connections ORDER BY name")) {
                try (ResultSet rows = statement.executeQuery()) {
                    List<SavedConnection> connections = new ArrayList<>();
                    while (rows.next()) {
                        connections.add(map(rows));
                    }
                    return connections;
                }
            } catch (SQLException e) {
                throw new ConnectionStoreException("Could not list saved connections", e);
            }
        }
    }

    @Override
    public SavedConnection create(NewConnection connection) {
        synchronized (database) {
            Instant now = clock.instant();
            String insert = "INSERT INTO saved_connections (name, dbms_id, host, port, db_name,"
                    + " user_name, options, file, created_at, updated_at)"
                    + " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
            try (PreparedStatement statement = database.connection().prepareStatement(insert, Statement.RETURN_GENERATED_KEYS)) {
                bindFields(statement, connection);
                statement.setString(9, now.toString());
                statement.setString(10, now.toString());
                statement.executeUpdate();
                long id = generatedId(statement);
                return new SavedConnection(
                        id,
                        connection.name(),
                        connection.dbmsId(),
                        connection.host(),
                        connection.port(),
                        connection.dbName(),
                        connection.user(),
                        connection.options(),
                        connection.file(),
                        now,
                        now);
            } catch (SQLException e) {
                if (isDuplicateName(e)) {
                    throw new DuplicateConnectionNameException(connection.name(), e);
                }
                throw new ConnectionStoreException("Could not save the connection", e);
            }
        }
    }

    @Override
    public Optional<SavedConnection> update(long id, NewConnection connection) {
        synchronized (database) {
            String update = "UPDATE saved_connections SET name = ?, dbms_id = ?, host = ?, port = ?,"
                    + " db_name = ?, user_name = ?, options = ?, file = ?, updated_at = ? WHERE id = ?";
            try (PreparedStatement statement = database.connection().prepareStatement(update)) {
                bindFields(statement, connection);
                statement.setString(9, clock.instant().toString());
                statement.setLong(10, id);
                if (statement.executeUpdate() == 0) {
                    return Optional.empty();
                }
            } catch (SQLException e) {
                if (isDuplicateName(e)) {
                    throw new DuplicateConnectionNameException(connection.name(), e);
                }
                throw new ConnectionStoreException("Could not update the connection", e);
            }
            return find(id);
        }
    }

    private Optional<SavedConnection> find(long id) {
        try (PreparedStatement statement = database.connection().prepareStatement(
                "SELECT " + COLUMNS + " FROM saved_connections WHERE id = ?")) {
            statement.setLong(1, id);
            try (ResultSet rows = statement.executeQuery()) {
                return rows.next() ? Optional.of(map(rows)) : Optional.empty();
            }
        } catch (SQLException e) {
            throw new ConnectionStoreException("Could not read the connection", e);
        }
    }

    @Override
    public boolean delete(long id) {
        synchronized (database) {
            try (PreparedStatement statement = database.connection().prepareStatement(
                    "DELETE FROM saved_connections WHERE id = ?")) {
                statement.setLong(1, id);
                return statement.executeUpdate() > 0;
            } catch (SQLException e) {
                throw new ConnectionStoreException("Could not delete the connection", e);
            }
        }
    }

    private long generatedId(PreparedStatement statement) throws SQLException {
        try (ResultSet keys = statement.getGeneratedKeys()) {
            if (keys.next()) {
                return keys.getLong(1);
            }
        }
        try (PreparedStatement lastId = database.connection().prepareStatement("SELECT last_insert_rowid()")) {
            try (ResultSet rows = lastId.executeQuery()) {
                return rows.next() ? rows.getLong(1) : -1;
            }
        }
    }

    /** Binds the eight profile columns shared by INSERT and UPDATE as parameters 1-8. */
    private static void bindFields(PreparedStatement statement, NewConnection connection) throws SQLException {
        statement.setString(1, connection.name());
        statement.setString(2, connection.dbmsId());
        statement.setString(3, connection.host());
        statement.setString(4, connection.port());
        statement.setString(5, connection.dbName());
        statement.setString(6, connection.user());
        statement.setString(7, connection.options());
        statement.setString(8, connection.file());
    }

    // name is the table's only UNIQUE column
    private static boolean isDuplicateName(SQLException e) {
        return e instanceof SQLiteException sqliteException
                && sqliteException.getResultCode() == SQLiteErrorCode.SQLITE_CONSTRAINT_UNIQUE;
    }

    private static SavedConnection map(ResultSet rows) throws SQLException {
        return new SavedConnection(
                rows.getLong("id"),
                rows.getString("name"),
                rows.getString("dbms_id"),
                rows.getString("host"),
                rows.getString("port"),
                rows.getString("db_name"),
                rows.getString("user_name"),
                rows.getString("options"),
                rows.getString("file"),
                Instant.parse(rows.getString("created_at")),
                Instant.parse(rows.getString("updated_at")));
    }
}
