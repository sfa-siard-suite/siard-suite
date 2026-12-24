package ch.admin.bar.siard2.jdbc;

import org.junit.jupiter.api.Test;
import org.testcontainers.containers.OracleContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Spec oracle-archive-export: rows are fetched in batches of 1000 unless the caller sets another size (issue #284). */
@Testcontainers
class OracleFetchSizeTest {

    @Container
    static OracleContainer db = new OracleContainer("gvenzl/oracle-xe:21-slim-faststart");

    @Test
    void fetches_1000_rows_by_default() throws SQLException {
        try (Connection connection = new OracleDriver().connect(db.getJdbcUrl(), credentials());
             Statement statement = connection.createStatement();
             // as PrimaryDataTransfer.openTable creates it
             Statement archiveStatement = connection.createStatement(ResultSet.TYPE_FORWARD_ONLY,
                     ResultSet.CONCUR_READ_ONLY, ResultSet.HOLD_CURSORS_OVER_COMMIT)) {
            assertEquals(1000, statement.getFetchSize());
            assertEquals(1000, archiveStatement.getFetchSize());
        }
    }

    @Test
    void keeps_the_fetch_size_set_by_the_caller() throws SQLException {
        Properties info = credentials();
        info.put("defaultRowPrefetch", "7");

        try (Connection connection = new OracleDriver().connect(db.getJdbcUrl(), info);
             Statement statement = connection.createStatement()) {
            assertEquals(7, statement.getFetchSize());
        }
    }

    private static Properties credentials() {
        Properties info = new Properties();
        info.put("user", db.getUsername());
        info.put("password", db.getPassword());
        return info;
    }
}
