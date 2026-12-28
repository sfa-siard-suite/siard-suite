package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.Schema;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.TableRecordDispenser;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siardsuite.localwebapp.preview.DatabasePreviews;
import ch.admin.bar.siardsuite.localwebapp.preview.Preview;
import ch.admin.bar.siardsuite.localwebapp.preview.PreviewFixtures;
import ch.admin.bar.siardsuite.localwebapp.preview.PreviewRequest;
import ch.admin.bar.siardsuite.localwebapp.preview.PreviewState;
import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.Response;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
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
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.RUNS;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.awaitEnd;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.request;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.start;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec requirement "Content of a full archive", and cancelling and failing, against a real PostgreSQL. Needs Docker: run with
 * {@code ./gradlew :siard-web:local:backend:databaseTest}.
 */
@Tag("database")
@QuarkusTest
class PostgresArchiveRunTest {

    private static final Duration WAIT = Duration.ofMinutes(1);

    // the image siard-cmd's PostgreSQL tests use
    private static final PostgreSQLContainer<?> DATABASE =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:18")).withDatabaseName("customers_db");

    @Inject
    DatabasePreviews previews;

    @TempDir
    Path dir;

    private Preview preview;

    @BeforeAll
    static void startDatabase() throws SQLException {
        DATABASE.start();
        execute("CREATE TABLE public.customer (id INTEGER, name VARCHAR(100), active BOOLEAN)",
                "INSERT INTO public.customer VALUES (1, 'Ada', true), (2, 'Ben', true), (3, 'Cleo', false)",
                "CREATE TABLE public.orders (id INTEGER)",
                "INSERT INTO public.orders SELECT generate_series(1, 5)",
                "CREATE VIEW public.active_customer AS SELECT id, name FROM public.customer WHERE active");
    }

    @AfterEach
    void closePreview() {
        if (preview != null) {
            previews.delete(preview.id());
        }
    }

    @Test
    void recordsAndMetadataAreWritten() throws Exception {
        Path target = dir.resolve("customers.siard");

        // spec "Run starts": 202 with a run id
        String runId = start(request(readyPreview(), "full", target));
        Response run = awaitEnd(runId, WAIT);

        // spec "Records of a finished run"
        assertEquals("done", run.path("state.state"));
        assertEquals(8, run.<Integer>path("state.records"));
        assertEquals(3, run.<Integer>path("tables.find { it.table == 'customer' }.records"));
        assertEquals(5, run.<Integer>path("tables.find { it.table == 'orders' }.records"));
        assertEquals(List.of("customers.siard"), names());
        Archive archive = open(target);
        try {
            assertEquals("customers_db", archive.getMetaData().getDbName());
            assertEquals("City archive", archive.getMetaData().getDataOwner());
            assertEquals("1998-2020", archive.getMetaData().getDataOriginTimespan());
            Schema schema = archive.getSchema("public");
            assertEquals(3, countRecords(schema.getTable("customer")));
            assertEquals(5, countRecords(schema.getTable("orders")));
            // spec "Views as tables", without the option
            assertNull(schema.getTable("active_customer"));
            assertNotNull(schema.getMetaSchema().getMetaView("active_customer"));
        } finally {
            archive.close();
        }

        // spec "Content is not disclosed without a session"
        given().get(RUNS + "/" + runId).then().statusCode(401)
                .body(not(containsString("customer"))).body(not(containsString("City archive")));
    }

    @Test
    void viewsAsTables() throws Exception {
        Path target = dir.resolve("views.siard");
        Map<String, Object> request = request(readyPreview(), "full", target);
        request.put("viewsAsTables", true);

        assertEquals("done", awaitEnd(start(request), WAIT).path("state.state"));

        Archive archive = open(target);
        try {
            assertEquals(2, countRecords(archive.getSchema("public").getTable("active_customer")));
        } finally {
            archive.close();
        }
    }

    @Test
    void slowQuery() throws Exception {
        // longer than siard-cmd's default limit of 30 seconds
        execute("CREATE VIEW public.slow AS SELECT 1 AS id FROM pg_sleep(35)");
        try {
            Map<String, Object> request = request(readyPreview(), "full", dir.resolve("slow.siard"));
            request.put("viewsAsTables", true);

            // the view is queried twice: for its number of records and for the records
            assertEquals("done", awaitEnd(start(request), Duration.ofMinutes(3)).path("state.state"));
        } finally {
            execute("DROP VIEW public.slow");
        }
    }

    @Test
    void largeObjectsInAFolder() throws Exception {
        execute("CREATE TABLE public.photos (id INTEGER, photo BYTEA)",
                "INSERT INTO public.photos VALUES (1, decode(repeat('07', 10000), 'hex')), (2, NULL)");
        try {
            Path target = dir.resolve("My Photos.siard");
            Map<String, Object> request = request(readyPreview(), "full", target);
            request.put("storeLobsExternally", true);

            Response run = awaitEnd(start(request), WAIT);

            assertEquals("done", run.path("state.state"));
            assertEquals(dir.resolve("My Photos_lobs").toString(), run.path("writtenLobFolder"));
            assertEquals(List.of("My Photos.siard", "My Photos_lobs"), names());
            byte[] photo = new byte[10_000];
            Arrays.fill(photo, (byte) 7);
            assertArrayEquals(photo, Files.readAllBytes(
                    dir.resolve("My Photos_lobs/public/photos/photo/record0.bin")));
            Archive archive = open(target);
            try {
                TableRecordDispenser records = archive.getSchema("public").getTable("photos").openTableRecords();
                assertArrayEquals(photo, records.get().getCell(1).getBytes());
                records.close();
            } finally {
                archive.close();
            }
        } finally {
            execute("DROP TABLE public.photos");
        }
    }

    /** Waits until a session of the database is in the state of the condition. */
    private static void awaitQuery(String condition) throws Exception {
        Instant end = Instant.now().plus(WAIT);
        try (Connection connection = connect(); Statement statement = connection.createStatement()) {
            while (Instant.now().isBefore(end)) {
                try (ResultSet found = statement.executeQuery("SELECT 1 FROM pg_stat_activity WHERE " + condition)) {
                    if (found.next()) {
                        return;
                    }
                }
                Thread.sleep(100);
            }
        }
        throw new AssertionError("no session with " + condition);
    }

    private String readyPreview() throws Exception {
        return readyPreview(DATABASE.getUsername(), DATABASE.getPassword());
    }

    private String readyPreview(String user, String password) throws Exception {
        preview = previews.start(new PreviewRequest("postgresql", DATABASE.getHost(),
                String.valueOf(DATABASE.getMappedPort(PostgreSQLContainer.POSTGRESQL_PORT)),
                DATABASE.getDatabaseName(), user, null, password));
        assertInstanceOf(PreviewState.Ready.class, PreviewFixtures.awaitFinal(preview));
        return preview.id();
    }

    private static Archive open(Path file) throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.openReadOnly(file.toFile());
        return archive;
    }

    private static int countRecords(Table table) throws IOException {
        TableRecordDispenser records = table.openTableRecords();
        try {
            int count = 0;
            while (records.get() != null) {
                count++;
            }
            return count;
        } finally {
            records.close();
        }
    }

    private List<String> names() throws IOException {
        try (Stream<Path> files = Files.list(dir)) {
            return files.map(file -> file.getFileName().toString()).sorted().toList();
        }
    }

    private static Connection connect() throws SQLException {
        return DriverManager.getConnection(DATABASE.getJdbcUrl(), DATABASE.getUsername(), DATABASE.getPassword());
    }

    private static void execute(String... statements) throws SQLException {
        try (Connection connection = connect(); Statement statement = connection.createStatement()) {
            for (String sql : statements) {
                statement.execute(sql);
            }
        }
    }
}
