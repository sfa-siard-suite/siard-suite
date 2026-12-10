package ch.admin.bar.siardsuite.localwebapp.preview;

import ch.admin.bar.siardsuite.localwebapp.support.MutableClock;
import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec requirement "Preview archive holds the structure only" against a real PostgreSQL. Needs
 * Docker: run with {@code ./gradlew :siard-web:local:backend:databaseTest}.
 */
@Tag("database")
@QuarkusTest
class PostgresPreviewTest {

    // the image siard-cmd's PostgreSQL tests use
    private static final PostgreSQLContainer<?> DATABASE =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:13"));

    @Inject
    DatabasePreviews previews;

    @Inject
    ArchiveRegistry registry;

    @Inject
    MutableClock clock;

    private Preview started;

    @BeforeAll
    static void startDatabase() throws SQLException {
        DATABASE.start();
        try (Connection connection = adminConnection(); Statement statement = connection.createStatement()) {
            statement.execute("CREATE TABLE public.customer (id INTEGER, name VARCHAR(100))");
        }
    }

    @AfterEach
    void closePreview() {
        if (started != null) {
            previews.delete(started.id());
        }
    }

    @Test
    void structureIsBrowsable() throws Exception {
        String archive = "/api/archives/" + awaitReady();

        int schema = Sessions.authenticated().get(archive)
                .then().statusCode(200)
                .extract().path("schemas.find { it.name == 'public' }.index");
        String schemaPath = archive + "/schemas/" + schema;
        Map<String, Object> customer = Sessions.authenticated().get(schemaPath)
                .then().statusCode(200)
                .extract().path("tables.find { it.name == 'customer' }");
        assertEquals(2, customer.get("columnCount"));

        List<String> columns = Sessions.authenticated().get(schemaPath + "/tables/" + customer.get("index"))
                .then().statusCode(200)
                .extract().path("columns.name");
        assertEquals(List.of("id", "name"), columns);
    }

    @Test
    void idlePreviewIsReleased() throws Exception {
        awaitReady();
        assertEquals(1, previewConnections());
        assertEquals(1, previewFiles());

        clock.advance(Duration.ofMinutes(31));
        registry.evictIdle();

        assertEquals(0, previewConnections());
        assertEquals(0, previewFiles());
    }

    @Test
    void readyPreviewHoldsNoTableLock() throws Exception {
        awaitReady();
        assertEquals(1, previewConnections());

        try (Connection connection = adminConnection();
             Statement statement = connection.createStatement();
             ResultSet result = statement.executeQuery("SELECT count(*) FROM pg_locks"
                     + " WHERE relation = 'public.customer'::regclass AND pid <> pg_backend_pid()")) {
            result.next();
            assertEquals(0, result.getInt(1), "the preview's row count still locks the table");
        }
    }

    @Test
    void wrongPassword() throws Exception {
        String wrong = "S3cret-preview!";
        LogCapture log = new LogCapture();
        log.start();
        try {
            started = previews.start(request(wrong));
            PreviewState state = PreviewFixtures.awaitFinal(started);
            assertEquals(new PreviewState.Failed(PreviewProblem.WRONG_CREDENTIALS), state);
        } finally {
            log.stop();
        }
        // spec "Password never leaks on failure" for a password the database rejects
        assertTrue(log.entries().stream().anyMatch(entry -> entry.contains("Database preview failed")),
                "failure not logged");
        assertTrue(log.entries().stream().noneMatch(entry -> entry.contains(wrong)), "password in the log");
    }

    private static PreviewRequest request(String password) {
        return new PreviewRequest("postgresql", DATABASE.getHost(),
                String.valueOf(DATABASE.getMappedPort(PostgreSQLContainer.POSTGRESQL_PORT)),
                DATABASE.getDatabaseName(), DATABASE.getUsername(), null, password);
    }

    private String awaitReady() throws Exception {
        started = previews.start(request(DATABASE.getPassword()));
        return assertInstanceOf(PreviewState.Ready.class, PreviewFixtures.awaitFinal(started)).archiveId();
    }

    /** Connections to the test database other than the one asking. */
    private static int previewConnections() throws SQLException {
        try (Connection connection = adminConnection();
             Statement statement = connection.createStatement();
             ResultSet result = statement.executeQuery("SELECT count(*) FROM pg_stat_activity"
                     + " WHERE datname = current_database() AND pid <> pg_backend_pid()")) {
            result.next();
            return result.getInt(1);
        }
    }

    private static long previewFiles() throws IOException {
        try (Stream<Path> files = Files.list(Path.of(System.getProperty("java.io.tmpdir")))) {
            return files.filter(file -> file.getFileName().toString().startsWith("siard-preview-")).count();
        }
    }

    private static Connection adminConnection() throws SQLException {
        return DriverManager.getConnection(DATABASE.getJdbcUrl(), DATABASE.getUsername(), DATABASE.getPassword());
    }
}
