package ch.admin.bar.siard2.cmd.oracle;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.Schema;
import ch.admin.bar.siard2.api.TableRecord;
import ch.admin.bar.siard2.api.TableRecordDispenser;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siard2.cmd.SiardCliTest;
import ch.admin.bar.siard2.cmd.utils.OracleTestDb;
import ch.admin.bar.siard2.cmd.utils.SqlScripts;
import ch.admin.bar.siard2.cmd.utils.TestResourcesResolver;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.testcontainers.containers.OracleContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.MountableFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

import static org.assertj.core.api.Assertions.assertThat;

/** Spec oracle-archive-export: rows are fetched in batches of 1000 and keep their values across batches (issue #284). */
@Testcontainers
class OracleFetchSizeIT {

    // not the DBA user: archiving is slow when it sees the metadata of all system objects
    private static final String USER = "MY_TEST";
    private static final int VALUE_ROWS = 2500;

    @Container
    static final OracleContainer database = OracleTestDb.newContainer()
            .withCopyFileToContainer(
                    MountableFile.forHostPath(TestResourcesResolver.resolve(SqlScripts.Oracle.CREATE_USER_WITH_ALL_PRIVILEGES).toPath()),
                    "/container-entrypoint-initdb.d/00_create_user.sql");

    @TempDir
    static Path tempDir;

    private static Archive archive;

    @BeforeAll
    static void createAndArchiveTables() throws SQLException, IOException {
        try (Connection connection = DriverManager.getConnection(database.getJdbcUrl(), USER, "password");
             Statement statement = nativeStatement(connection)) {
            statement.execute("CREATE TABLE FETCH_COUNT_TEST (FLAG CHAR(1))");
            statement.execute("INSERT INTO FETCH_COUNT_TEST SELECT 'X' FROM DUAL CONNECT BY LEVEL <= 10000");
            statement.execute("CREATE TABLE LOB_TEST (ID NUMBER(10), C CLOB, B BLOB)");
            statement.execute("CREATE TABLE LONG_TEST (ID NUMBER(10), L LONG)");
            statement.execute("""
                    DECLARE
                      v VARCHAR2(5000);
                    BEGIN
                      FOR i IN 1 .. %d LOOP
                        v := RPAD(TO_CHAR(i), 5000, 'x');
                        INSERT INTO LOB_TEST VALUES (i, v, UTL_RAW.CAST_TO_RAW(v));
                        INSERT INTO LONG_TEST VALUES (i, v);
                      END LOOP;
                    END;""".formatted(VALUE_ROWS));
        }

        Path file = tempDir.resolve("fetch-size.siard");
        var result = SiardCliTest.execute("archive",
                "--jdbc-url=" + database.getJdbcUrl(),
                "--user=" + USER,
                "--password=password",
                "--schema=" + USER,
                "--siard-file=" + file);
        assertThat(result.exitCode()).as(result.err()).isZero();

        archive = ArchiveImpl.newInstance();
        archive.open(file.toFile());
    }

    @AfterAll
    static void closeArchive() throws IOException {
        if (archive != null) {
            archive.close();
        }
    }

    @Test
    void needsOneFetchPer1000Rows() throws SQLException, IOException {
        assertThat(countRows("FETCH_COUNT_TEST")).isEqualTo(10_000);

        try (Connection connection = DriverManager.getConnection(database.getJdbcUrl(), "IT_USER", "password");
             Statement statement = nativeStatement(connection);
             ResultSet resultSet = statement.executeQuery("SELECT SUM(FETCHES) FROM V$SQL"
                     + " WHERE PARSING_SCHEMA_NAME = '" + USER + "' AND SQL_TEXT LIKE 'SELECT%FLAG%FETCH_COUNT_TEST%'")) {
            assertThat(resultSet.next()).isTrue();
            assertThat(resultSet.getInt(1)).isBetween(10, 15);
        }
    }

    @Test
    void lobValuesStayWithTheirRow() throws IOException {
        assertThat(countRows("LOB_TEST")).isEqualTo(VALUE_ROWS);
        forEachRow("LOB_TEST", row -> {
            String expected = expectedValue(row);
            assertThat(row.getCell(1).getString()).isEqualTo(expected);
            assertThat(row.getCell(2).getBytes()).isEqualTo(expected.getBytes(StandardCharsets.US_ASCII));
        });
    }

    @Test
    void longValuesStayWithTheirRow() throws IOException {
        assertThat(countRows("LONG_TEST")).isEqualTo(VALUE_ROWS);
        forEachRow("LONG_TEST", row -> assertThat(row.getCell(1).getString()).isEqualTo(expectedValue(row)));
    }

    /** Works whether DriverManager picks the native driver or the wrapper, which cannot parse Oracle's own SQL. */
    private static Statement nativeStatement(Connection connection) throws SQLException {
        return connection.createStatement().unwrap(Statement.class);
    }

    private static String expectedValue(TableRecord row) throws IOException {
        String id = row.getCell(0).getString();
        return id + "x".repeat(5000 - id.length());
    }

    private static long countRows(String table) throws IOException {
        long[] rows = {0};
        forEachRow(table, row -> rows[0]++);
        return rows[0];
    }

    private static void forEachRow(String table, RowCheck check) throws IOException {
        Schema schema = archive.getSchema(USER);
        TableRecordDispenser rows = schema.getTable(table).openTableRecords();
        try {
            for (TableRecord row = rows.get(); row != null; row = rows.get()) {
                check.accept(row);
            }
        } finally {
            rows.close();
        }
    }

    private interface RowCheck {
        void accept(TableRecord row) throws IOException;
    }
}
