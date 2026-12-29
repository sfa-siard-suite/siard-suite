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
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.get;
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

    @Test
    void cancelWhileRecordsAreRead() throws Exception {
        // each text is a file of its own until the table is complete
        execute("CREATE TABLE public.a_big_table AS SELECT g AS id, md5(g::text) AS text"
                + " FROM generate_series(1, 3000000) g");
        try {
            String previewId = readyPreview();
            String run = start(request(previewId, "full", dir.resolve("a.siard")));
            Instant end = Instant.now().plus(WAIT);
            while (!"records".equals(get(run).path("state.phase")) || get(run).<Integer>path("state.percent") < 2) {
                assertTrue(Instant.now().isBefore(end), "no records are read");
                Thread.sleep(50);
            }

            Sessions.authenticated().delete(RUNS + "/" + run).then().statusCode(204);

            assertEquals("cancelled", awaitEnd(run, WAIT).path("state.state"));
            assertEquals(List.of(), names());
            assertTrue(previews.find(previewId).isPresent(), "the preview was closed");
            // spec "Try again after a cancel"
            assertEquals("done", awaitEnd(start(request(previewId, "metadata", dir.resolve("b.siard"))), WAIT)
                    .path("state.state"));
        } finally {
            execute("DROP TABLE public.a_big_table");
        }
    }

    @Test
    void cancelDuringALongQuery() throws Exception {
        execute("CREATE TABLE public.nap (id INTEGER)", "INSERT INTO public.nap VALUES (1)",
                "CREATE VIEW public.a_nap AS SELECT id FROM public.nap, pg_sleep(60)");
        try {
            Map<String, Object> request = request(readyPreview(), "full", dir.resolve("a.siard"));
            request.put("viewsAsTables", true);
            String run = start(request);
            awaitQuery("wait_event = 'PgSleep'");

            Instant start = Instant.now();
            Sessions.authenticated().delete(RUNS + "/" + run).then().statusCode(204);

            assertEquals("cancelled", awaitEnd(run, Duration.ofSeconds(20)).path("state.state"));
            assertTrue(Duration.between(start, Instant.now()).compareTo(Duration.ofSeconds(20)) < 0);
            assertEquals(List.of(), names());
            assertTrue(previews.find(preview.id()).isEmpty(), "the preview is still open");
        } finally {
            execute("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE pid <> pg_backend_pid()"
                    + " AND query LIKE '%a_nap%'", "DROP VIEW public.a_nap", "DROP TABLE public.nap");
        }
    }

    // as when the database is shut down: PostgreSQL ends the session with the same error
    @Test
    void connectionLost() throws Exception {
        execute("CREATE TABLE public.a_slow_table (id INTEGER)", "INSERT INTO public.a_slow_table VALUES (1)");
        try {
            String previewId = readyPreview();
            // the run waits for this lock when it reads the table's records
            try (Connection locking = connect(); Statement lock = locking.createStatement()) {
                locking.setAutoCommit(false);
                lock.execute("LOCK TABLE public.a_slow_table IN ACCESS EXCLUSIVE MODE");
                String run = start(request(previewId, "full", dir.resolve("a.siard")));
                awaitQuery("wait_event_type = 'Lock'");
                execute("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE wait_event_type = 'Lock'");

                Response failed = awaitEnd(run, WAIT);
                assertEquals("failed", failed.path("state.state"));
                assertEquals("connection-lost", failed.path("state.problem"));
                assertEquals(List.of(), names());
                assertTrue(previews.find(previewId).isEmpty(), "the preview is still open");
            }
        } finally {
            execute("DROP TABLE public.a_slow_table");
        }
    }

    @Test
    void tableMayNotBeRead() throws Exception {
        execute("CREATE TABLE public.salary (id INTEGER)", "INSERT INTO public.salary VALUES (1)",
                "CREATE ROLE clerk LOGIN PASSWORD 'clerk'", "GRANT USAGE ON SCHEMA public TO clerk",
                "GRANT SELECT ON ALL TABLES IN SCHEMA public TO clerk");
        try {
            String previewId = readyPreview("clerk", "clerk");
            // between the preview and the run
            execute("REVOKE SELECT ON public.salary FROM clerk");
            Response failed = awaitEnd(start(request(previewId, "full", dir.resolve("a.siard"))), WAIT);

            assertEquals("failed", failed.path("state.state"));
            assertEquals("access-denied", failed.path("state.problem"));
            assertEquals("salary", failed.path("state.table"));
            assertEquals(List.of(), names());
        } finally {
            execute("DROP TABLE public.salary", "DROP OWNED BY clerk", "DROP ROLE clerk");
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
