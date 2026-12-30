package ch.admin.bar.siard2.cmd.oracle;

import ch.admin.bar.siard2.cmd.SiardCliTest;
import ch.admin.bar.siard2.cmd.SiardConnection;
import ch.admin.bar.siard2.cmd.utils.OracleTestDb;
import ch.admin.bar.siard2.cmd.utils.SqlScripts;
import ch.admin.bar.siard2.cmd.utils.TestResourcesResolver;
import ch.admin.bar.siard2.cmd.utils.siard.utils.Unzipper;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.ThrowableProxyUtil;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.slf4j.LoggerFactory;
import org.testcontainers.containers.OracleContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.MountableFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/** Spec oracle-archive-export: every row is archived, connections use the wrapper, a rejected password does not leak (issue #278). */
@Testcontainers
class OracleRowExportIT {

    private static final String WRONG_PASSWORD = "wrongSecret278";

    @Container
    static final OracleContainer database = OracleTestDb.newContainer()
            .withCopyFileToContainer(
                    MountableFile.forHostPath(TestResourcesResolver.resolve(SqlScripts.Oracle.CREATE_USER_WITH_ALL_PRIVILEGES).toPath()),
                    "/container-entrypoint-initdb.d/00_create_user.sql");

    @BeforeAll
    static void createThreeRowTable() throws SQLException {
        try (Connection connection = DriverManager.getConnection(database.getJdbcUrl(), "IT_USER", "password");
             Statement statement = connection.createStatement()) {
            statement.execute("CREATE TABLE ROW_COUNT_TEST (FLAG CHAR(1))");
            // plain inserts: they work whether DriverManager picks the native driver or the wrapper
            for (int i = 0; i < 3; i++) {
                statement.execute("INSERT INTO ROW_COUNT_TEST VALUES ('X')");
            }
        }
    }

    @Test
    void archivesEveryRowOfATable(@TempDir Path tempDir) throws IOException {
        Path archive = tempDir.resolve("rows.siard");

        var result = SiardCliTest.execute("archive",
                "--overwrite",
                "--jdbc-url=" + database.getJdbcUrl(),
                "--user=IT_USER",
                "--password=password",
                "--siard-file=" + archive);

        assertThat(result.exitCode()).isZero();
        assertThat(result.out()).contains("Total: 3 records");

        Path extracted = Files.createDirectory(tempDir.resolve("extracted"));
        new Unzipper(archive.toFile(), extracted.toFile()).unzip();
        assertThat(Files.readString(extracted.resolve("header/metadata.xml"))).contains("<rows>3</rows>");
        assertThat(countRowElements(extracted.resolve("content"))).isEqualTo(3);
    }

    @Test
    void desktopAndWebConnectionPathReturnsWrapperConnection() throws SQLException {
        // the desktop app and the web agent's preview open connections through SiardConnection.connect
        try (Connection connection = SiardConnection.connect("ch.admin.bar.siard2.jdbc.OracleDriver",
                database.getJdbcUrl(), "IT_USER", "password");
             Statement statement = connection.createStatement();
             ResultSet resultSet = statement.executeQuery("SELECT 1 FROM DUAL")) {
            assertThat(connection).isInstanceOf(ch.admin.bar.siard2.jdbc.OracleConnection.class);
            assertThat(resultSet.next()).isTrue();
            assertThat(resultSet.getInt(1)).isEqualTo(1);
        }
    }

    @Test
    void rejectedPasswordDoesNotLeak(@TempDir Path tempDir) {
        Logger rootLogger = (Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
        ListAppender<ILoggingEvent> logAppender = new ListAppender<>();
        logAppender.start();
        rootLogger.addAppender(logAppender);
        try {
            var result = SiardCliTest.execute("archive",
                    "--jdbc-url=" + database.getJdbcUrl(),
                    "--user=IT_USER",
                    "--password=" + WRONG_PASSWORD,
                    "--siard-file=" + tempDir.resolve("rejected.siard"));

            assertThat(result.exitCode()).isNotZero();
            assertThat(result.out() + result.err()).contains("ORA-01017");
            assertThat(result.out()).doesNotContain(WRONG_PASSWORD);
            assertThat(result.err()).doesNotContain(WRONG_PASSWORD);
            assertThat(logAppender.list).noneMatch(e -> loggedText(e).contains(WRONG_PASSWORD));
        } finally {
            rootLogger.detachAppender(logAppender);
        }
    }

    /** The message and, if an exception was logged, its stack trace with all causes. */
    private static String loggedText(ILoggingEvent event) {
        String message = event.getFormattedMessage();
        return event.getThrowableProxy() == null
                ? message
                : message + "\n" + ThrowableProxyUtil.asString(event.getThrowableProxy());
    }

    private static long countRowElements(Path content) throws IOException {
        Pattern row = Pattern.compile("<row>");
        try (Stream<Path> files = Files.walk(content)) {
            return files.filter(file -> file.toString().endsWith(".xml"))
                        .mapToLong(file -> {
                            try {
                                return row.matcher(Files.readString(file)).results().count();
                            } catch (IOException e) {
                                throw new IllegalStateException(e);
                            }
                        })
                        .sum();
        }
    }
}
