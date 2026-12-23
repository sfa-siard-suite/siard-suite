package ch.admin.bar.siard2.jdbc;

import ch.admin.bar.siard2.OracleDatasourceFactory;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.containers.OracleContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Reads more than {@link Integer#MAX_VALUE} rows through the wrapper (issue #278).
 * Runs for an hour or more, so only by hand: {@code ORACLE_ROW_OVERFLOW_TEST=true ./gradlew :jdbc-oracle:test --tests '*OracleRowCountOverflowTest'}.
 */
@Testcontainers
@EnabledIfEnvironmentVariable(named = "ORACLE_ROW_OVERFLOW_TEST", matches = "true")
class OracleRowCountOverflowTest {

    private static final long EXPECTED_ROWS = 50_000L * 50_000L;
    private static final String QUERY = """
            SELECT 1 FROM
              (SELECT LEVEL FROM DUAL CONNECT BY LEVEL <= 50000),
              (SELECT LEVEL FROM DUAL CONNECT BY LEVEL <= 50000)""";

    @Container
    static OracleContainer db = new OracleContainer("gvenzl/oracle-xe:21-slim-faststart");

    @Test
    void reads_all_rows_beyond_integer_max_value() throws SQLException {
        try (Connection connection = new OracleDatasourceFactory().create(db).getConnection();
             // unwrapped: the wrapper parses ISO SQL, which has no CONNECT BY
             Statement statement = connection.createStatement().unwrap(Statement.class)) {
            // fetch size 10 would need 250 million round trips; the size only moves where an int counter stops
            statement.setFetchSize(10_000);
            long rows = 0;
            try (ResultSet resultSet = statement.executeQuery(QUERY)) {
                while (resultSet.next()) {
                    rows++;
                }
            }
            System.out.println("OracleRowCountOverflowTest read " + rows + " rows");
            assertEquals(EXPECTED_ROWS, rows);
        }
    }
}
