package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunDto.TableRecords;
import ch.admin.bar.siardsuite.localwebapp.database.DbmsConnectionData;
import ch.admin.bar.siardsuite.localwebapp.preview.DatabasePreviews;
import ch.admin.bar.siardsuite.localwebapp.preview.JdbcPreviewLoader;
import ch.admin.bar.siardsuite.localwebapp.preview.PreviewFixtures;
import ch.admin.bar.siardsuite.localwebapp.preview.PreviewState;
import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import ch.enterag.utils.background.Progress;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import io.restassured.response.Response;
import io.restassured.specification.RequestSpecification;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;
import java.util.stream.Stream;

import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.RUNS;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.awaitState;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.get;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.post;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.request;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.start;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeFalse;

/**
 * Specs local-web-archive-run and "A running archive run keeps its preview" through the REST API. The preview has a
 * fake loader; a full run has a fake writer that waits until released, a metadata run the real one. Full runs
 * against a database are in {@link PostgresArchiveRunTest}.
 */
@QuarkusTest
class ArchiveRunsResourceTest {

    private static final String RUN_RUNNING = "urn:siard-suite:archive-run-running";
    private static final Map<String, String> PREVIEW = Map.of("dbmsId", "postgresql", "host", "localhost",
            "port", "5432", "dbName", "shop", "user", "admin", "password", "s3cret-Pa55");

    @Inject
    DatabasePreviews previews;

    @Inject
    ArchiveRegistry registry;

    @TempDir
    Path dir;

    private final List<Path> previewFiles = new ArrayList<>();
    private final List<AtomicBoolean> closed = new ArrayList<>();
    private final List<String> startedPreviews = new ArrayList<>();
    private final List<String> startedRuns = new ArrayList<>();
    private final CountDownLatch loading = new CountDownLatch(1);
    private final CountDownLatch writing = new CountDownLatch(1);
    private volatile boolean failing;
    private Path folder;

    @BeforeEach
    void fakes() throws IOException {
        folder = Files.createDirectory(dir.resolve("target"));
        loading.countDown();
        installLoader(loading);
        QuarkusMock.installMockForType(new ArchiveRunWriter() {
            @Override
            public List<TableRecords> writeFull(ArchiveRun run, Connection connection, Path file)
                    throws IOException, SQLException {
                PreviewFixtures.writeStructure(file);
                run.readingRecords();
                run.notifyProgress(40);
                try {
                    while (!writing.await(10, TimeUnit.MILLISECONDS)) {
                        if (run.cancelRequested()) {
                            throw new IOException("cancelled");
                        }
                    }
                } catch (InterruptedException e) {
                    throw new IOException(e);
                }
                if (failing) {
                    throw new SQLException("failed");
                }
                return List.of(new TableRecords("public", "customer", 3), new TableRecords("public", "orders", 5));
            }
        }, ArchiveRunWriter.class);
    }

    private void installLoader(CountDownLatch released) {
        QuarkusMock.installMockForType(new JdbcPreviewLoader() {
            @Override
            public Loaded load(DbmsConnectionData database, Progress progress, Consumer<Connection> connected)
                    throws Exception {
                AtomicBoolean isClosed = new AtomicBoolean();
                Path file = dir.resolve("preview-" + previewFiles.size() + ".siard");
                previewFiles.add(file);
                closed.add(isClosed);
                Connection connection = PreviewFixtures.connection(isClosed);
                connected.accept(connection);
                while (!released.await(10, TimeUnit.MILLISECONDS)) {
                    if (progress.cancelRequested()) {
                        throw new SQLException("connection closed");
                    }
                }
                PreviewFixtures.writeStructure(file);
                return new Loaded(file, connection);
            }
        }, JdbcPreviewLoader.class);
    }

    @AfterEach
    void endAll() throws Exception {
        writing.countDown();
        for (String run : startedRuns) {
            if (get(run).statusCode() == 200) {
                ArchiveRunFixtures.awaitEnd(run, java.time.Duration.ofSeconds(20));
            }
        }
        startedPreviews.forEach(previews::delete);
        registry.closeAll();
    }

    // --- Start an archive run

    @Test
    void invalidRequests() throws Exception {
        String preview = readyPreview();
        Path target = folder.resolve("a.siard");
        assertRefused(with(request(preview, "full", target), "kind", "partial"), 400);
        assertRefused(with(request(preview, "full", target), "path", "a.siard"), 400);
        assertRefused(with(request(preview, "full", target), "path", folder.toString()), 400);
        assertRefused(with(request(preview, "full", target), "metadata", Map.of("dataOwner", "City archive")), 400);
        assertRefused(with(request(preview, "full", target), "metadata",
                Map.of("dataOwner", " ", "dataOriginTimespan", "2020")), 400);
        assertRefused(with(request(preview, "full", target), "lobFolder", folder.toString()), 400);
        assertRefused(with(request(preview, "full", target), "previewId", null), 400);
        assertReady(preview);
    }

    @Test
    void previewNotReady() throws Exception {
        Path target = folder.resolve("a.siard");
        assertRefused(request("AAAAAAAAAAAAAAAAAAAAAA", "full", target), 404);

        String closedPreview = readyPreview();
        previews.delete(closedPreview);
        assertRefused(request(closedPreview, "full", target), 404);

        installLoader(new CountDownLatch(1));
        assertRefused(request(startPreview(), "full", target), 404);
    }

    @Test
    void targetFolderMissingOrReadOnly() throws Exception {
        String preview = readyPreview();
        post(request(preview, "full", folder.resolve("missing/a.siard")))
                .then().statusCode(422).body("type", equalTo(ArchiveRuns.TARGET_NOT_WRITABLE));
        assertReady(preview);

        // Windows has no read-only folders
        assumeFalse(File.separatorChar == '\\', "POSIX permissions");
        assertTrue(folder.toFile().setWritable(false, false));
        try {
            assumeFalse(Files.isWritable(folder), "running as a user who can write everywhere");
            post(request(preview, "full", folder.resolve("a.siard")))
                    .then().statusCode(422).body("type", equalTo(ArchiveRuns.TARGET_NOT_WRITABLE));
        } finally {
            folder.toFile().setWritable(true, true);
        }
        assertReady(preview);
    }

    @Test
    void targetIsOpen() throws Exception {
        String preview = readyPreview();
        Path target = folder.resolve("sample.siard");
        PreviewFixtures.writeStructure(target);
        byte[] bytes = Files.readAllBytes(target);
        Sessions.authenticated().contentType(ContentType.JSON).body(Map.of("path", target.toString()))
                .post("/api/archive-files").then().statusCode(201);

        post(request(preview, "full", target))
                .then().statusCode(409).body("type", equalTo(ArchiveRegistry.TARGET_OPEN));

        assertArrayEquals(bytes, Files.readAllBytes(target));
        assertEquals(List.of("sample.siard"), names(folder));
    }

    @Test
    void startWithoutASession() throws Exception {
        String preview = readyPreview();
        for (String kind : List.of("full", "metadata")) {
            for (RequestSpecification request : withoutSession()) {
                request.contentType(ContentType.JSON).body(request(preview, kind, folder.resolve("a.siard")))
                        .post(RUNS).then().statusCode(401);
            }
        }
        assertEquals(List.of(), names(folder));
        assertReady(preview);
    }

    // --- Read, cancel, seen

    @Test
    void runIsRead() throws Exception {
        String preview = readyPreview();
        Path target = folder.resolve("a.siard");
        String run = startRun(with(request(preview, "full", target), "viewsAsTables", true));
        awaitPercent(run, 40);

        get(run).then().statusCode(200)
                .body("runId", equalTo(run)).body("previewId", equalTo(preview)).body("dbName", equalTo("shop"))
                .body("kind", equalTo("full")).body("viewsAsTables", equalTo(true))
                .body("requestedPath", equalTo(target.toString())).body("path", equalTo(target.toString()))
                .body("metadata.dataOwner", equalTo("City archive"))
                .body("state.state", equalTo("running")).body("state.phase", equalTo("records"))
                .body("tables", hasSize(0));

        writing.countDown();
        awaitState(run, "done");
        get(run).then().body("state.records", equalTo(8)).body("tables.table", equalTo(List.of("customer", "orders")))
                .body("tables.records", equalTo(List.of(3, 5))).body("seen", equalTo(false));
    }

    @Test
    void replacedRun() throws Exception {
        String preview = readyPreview();
        String first = startRun(request(preview, "metadata", folder.resolve("a.siard")));
        awaitState(first, "done");
        startRun(request(preview, "metadata", folder.resolve("b.siard")));
        get(first).then().statusCode(404);
    }

    @Test
    void unknownRun() {
        String unknown = RUNS + "/AAAAAAAAAAAAAAAAAAAAAA";
        Sessions.authenticated().get(unknown).then().statusCode(404).contentType("application/problem+json");
        Sessions.authenticated().delete(unknown).then().statusCode(404);
        Sessions.authenticated().put(unknown + "/seen").then().statusCode(404);
    }

    @Test
    void seenIsKept() throws Exception {
        String run = startRun(request(readyPreview(), "metadata", folder.resolve("a.siard")));
        awaitState(run, "done");
        Sessions.authenticated().put(RUNS + "/" + run + "/seen").then().statusCode(204);
        get(run).then().body("seen", equalTo(true));
    }

    @Test
    void readCancelAndSeenWithoutASession() throws Exception {
        String run = startRun(request(readyPreview(), "full", folder.resolve("a.siard")));
        for (RequestSpecification request : withoutSession()) {
            request.get(RUNS + "/" + run).then().statusCode(401)
                    .body(not(containsString("City archive"))).body(not(containsString("a.siard")));
        }
        for (RequestSpecification request : withoutSession()) {
            request.delete(RUNS + "/" + run).then().statusCode(401);
        }
        for (RequestSpecification request : withoutSession()) {
            request.put(RUNS + "/" + run + "/seen").then().statusCode(401);
        }
        get(run).then().body("state.state", equalTo("running")).body("state.cancelling", equalTo(false))
                .body("seen", equalTo(false));
    }

    // --- One run at a time

    @Test
    void secondRun() throws Exception {
        String preview = readyPreview();
        String first = startRun(request(preview, "full", folder.resolve("a.siard")));

        post(request(preview, "metadata", folder.resolve("b.siard")))
                .then().statusCode(409).body("type", equalTo(RUN_RUNNING));
        for (RequestSpecification request : withoutSession()) {
            request.contentType(ContentType.JSON).body(request(preview, "full", folder.resolve("b.siard")))
                    .post(RUNS).then().statusCode(401).body(not(containsString(RUN_RUNNING)));
        }

        writing.countDown();
        awaitState(first, "done");
        assertEquals(List.of("a.siard"), names(folder));
    }

    @Test
    void twoRunsAtTheSameMoment() throws Exception {
        String preview = readyPreview();
        String cookie = Sessions.cookieValue();
        CountDownLatch go = new CountDownLatch(1);
        List<CompletableFuture<Response>> answers = Stream.of("a.siard", "b.siard")
                .map(name -> CompletableFuture.supplyAsync(() -> {
                    try {
                        go.await();
                    } catch (InterruptedException e) {
                        throw new IllegalStateException(e);
                    }
                    return given().cookie(Sessions.cookieName(), cookie).contentType(ContentType.JSON)
                            .body(request(preview, "full", folder.resolve(name))).post(RUNS);
                })).toList();
        go.countDown();

        List<Integer> statuses = new ArrayList<>();
        for (CompletableFuture<Response> answer : answers) {
            Response response = answer.get(30, TimeUnit.SECONDS);
            statuses.add(response.statusCode());
            if (response.statusCode() == 202) {
                startedRuns.add(response.path("runId"));
            }
        }
        assertEquals(List.of(202, 409), statuses.stream().sorted().toList());
    }

    // --- A running archive run keeps its preview

    @Test
    void newPreviewDuringARun() throws Exception {
        String preview = readyPreview();
        String run = startRun(request(preview, "full", folder.resolve("a.siard")));

        Sessions.authenticated().contentType(ContentType.JSON).body(PREVIEW).post("/api/database-previews")
                .then().statusCode(409).body("type", equalTo(RUN_RUNNING));
        for (RequestSpecification request : withoutSession()) {
            request.contentType(ContentType.JSON).body(PREVIEW).post("/api/database-previews")
                    .then().statusCode(401).body(not(containsString(RUN_RUNNING)));
        }

        assertEquals(1, previewFiles.size(), "database contacted");
        assertFalse(closed.get(0).get());
        writing.countDown();
        awaitState(run, "done");
        assertTrue(closed.get(0).get(), "the connection is closed after a full run");
        assertFalse(Files.exists(previewFiles.get(0)));
    }

    @Test
    void previewDeletedDuringARun() throws Exception {
        String preview = readyPreview();
        String run = startRun(request(preview, "full", folder.resolve("a.siard")));

        Sessions.authenticated().delete("/api/database-previews/" + preview)
                .then().statusCode(409).body("type", equalTo(RUN_RUNNING));

        assertFalse(closed.get(0).get());
        writing.countDown();
        awaitState(run, "done");
    }

    @Test
    void newPreviewAfterAFailedRun() throws Exception {
        String preview = readyPreview();
        failing = true;
        writing.countDown();
        String run = startRun(request(preview, "full", folder.resolve("a.siard")));
        awaitState(run, "failed");
        assertReady(preview);
        assertFalse(closed.get(0).get());
        assertEquals(List.of(), names(folder));

        readyPreview();

        assertTrue(closed.get(0).get());
    }

    // --- Save only the metadata, with the real writer

    @Test
    void metadataFileIsWritten() throws Exception {
        String preview = readyPreview();
        Path target = folder.resolve("a.siard");
        Map<String, Object> request = with(request(preview, "metadata", target), "metadata",
                Map.of("dataOwner", "City archive", "dataOriginTimespan", "1998-2020", "archiver", "Kim"));

        String run = startRun(request);
        awaitState(run, "done");

        assertNull(get(run).path("state.records"));
        assertEquals(List.of("a.siard"), names(folder));
        Archive archive = ArchiveImpl.newInstance();
        archive.openReadOnly(target.toFile());
        try {
            assertEquals("shop", archive.getMetaData().getDbName());
            assertEquals("City archive", archive.getMetaData().getDataOwner());
            assertEquals("1998-2020", archive.getMetaData().getDataOriginTimespan());
            assertEquals("Kim", archive.getMetaData().getArchiver());
            assertNull(archive.getMetaData().getDescription());
            assertTrue(archive.getSchema("public").getTable("customer").isEmpty());
        } finally {
            archive.close();
        }
        // another run needs no password
        assertReady(preview);
        assertFalse(closed.get(0).get());
    }

    @Test
    void optionsAreIgnoredForMetadata() throws Exception {
        Path lobs = Files.createDirectory(dir.resolve("lobs"));
        Files.writeString(lobs.resolve("notes.txt"), "notes");
        Path target = folder.resolve("a.siard");
        Map<String, Object> request = with(request(readyPreview(), "metadata", target), "viewsAsTables", true);
        request.put("storeLobsExternally", true);
        request.put("lobFolder", lobs.toString());

        awaitState(startRun(request), "done");

        assertEquals(List.of("notes.txt"), names(lobs));
        assertEquals(List.of("a.siard"), names(folder));
        Archive archive = ArchiveImpl.newInstance();
        archive.openReadOnly(target.toFile());
        try {
            assertNull(archive.getMetaData().getLobFolder());
            assertEquals(1, archive.getSchema("public").getMetaSchema().getMetaViews().size());
            assertNull(archive.getSchema("public").getTable("active_customer"));
        } finally {
            archive.close();
        }
    }

    // --- The target file is complete or untouched

    @Test
    void rejectedStartLeavesNothing() throws Exception {
        String preview = readyPreview();
        Path target = Files.writeString(folder.resolve("old.siard"), "older archive");
        for (RequestSpecification request : withoutSession()) {
            request.contentType(ContentType.JSON).body(request(preview, "metadata", target))
                    .post(RUNS).then().statusCode(401);
        }
        assertEquals("older archive", Files.readString(target));
        assertEquals(List.of("old.siard"), names(folder));
    }

    @Test
    void existingFileIsReplacedAtTheEnd() throws Exception {
        Path target = Files.writeString(folder.resolve("old.siard"), "older archive");
        String run = startRun(request(readyPreview(), "full", target));
        awaitPercent(run, 40);
        assertEquals("older archive", Files.readString(target));

        writing.countDown();
        awaitState(run, "done");

        assertEquals(List.of("old.siard"), names(folder));
        Archive archive = ArchiveImpl.newInstance();
        archive.openReadOnly(target.toFile());
        archive.close();
    }

    private String startRun(Map<String, Object> request) {
        String run = start(request);
        startedRuns.add(run);
        return run;
    }

    private String startPreview() {
        String id = Sessions.authenticated().contentType(ContentType.JSON).body(PREVIEW)
                .post("/api/database-previews").then().statusCode(202).extract().path("previewId");
        startedPreviews.add(id);
        return id;
    }

    private String readyPreview() throws Exception {
        String id = startPreview();
        PreviewFixtures.awaitFinal(previews.find(id).orElseThrow());
        assertReady(id);
        return id;
    }

    private void assertReady(String preview) {
        PreviewState.Ready ready = (PreviewState.Ready) previews.find(preview).orElseThrow().state();
        Sessions.authenticated().get("/api/archives/" + ready.archiveId()).then().statusCode(200);
    }

    private void assertRefused(Map<String, Object> request, int status) throws IOException {
        post(request).then().statusCode(status).contentType("application/problem+json");
        assertEquals(List.of(), names(folder));
    }

    private static void awaitPercent(String run, int percent) throws InterruptedException {
        for (int i = 0; i < 200; i++) {
            Integer actual = get(run).path("state.percent");
            if (actual != null && actual == percent) {
                return;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("the run did not reach " + percent + " %");
    }

    /** One request without a session cookie and one with a wrong one. */
    private static List<RequestSpecification> withoutSession() {
        return List.of(given(), given().cookie(Sessions.cookieName(), "not-the-secret"));
    }

    private static Map<String, Object> with(Map<String, Object> request, String key, Object value) {
        request.put(key, value);
        return request;
    }

    private static List<String> names(Path folder) throws IOException {
        try (Stream<Path> files = Files.list(folder)) {
            return files.map(file -> file.getFileName().toString()).sorted().toList();
        }
    }
}
