package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.Cell;
import ch.admin.bar.siard2.api.Schema;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.TableRecord;
import ch.admin.bar.siard2.api.TableRecordRetainer;
import ch.admin.bar.siardsuite.localwebapp.database.DbmsConnectionData;
import ch.admin.bar.siardsuite.localwebapp.preview.DatabasePreviews;
import ch.admin.bar.siardsuite.localwebapp.preview.JdbcPreviewLoader;
import ch.admin.bar.siardsuite.localwebapp.preview.PreviewFixtures;
import ch.admin.bar.siardsuite.localwebapp.preview.PreviewState;
import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import ch.enterag.utils.background.Progress;
import io.quarkus.test.junit.QuarkusMock;
import io.restassured.http.ContentType;
import io.restassured.specification.RequestSpecification;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.io.TempDir;

import java.io.Closeable;
import java.io.IOException;
import java.nio.file.DirectoryStream;
import java.nio.file.FileSystemException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;
import java.util.stream.Stream;

import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.get;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.post;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.start;
import static io.restassured.RestAssured.given;
import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Runs through the REST API without a database: the preview has a fake loader, and a full run a fake reader that
 * writes a few records and then waits until released. Everything else is the real code.
 */
abstract class ArchiveRunTestBase {

    static final Map<String, String> PREVIEW = Map.of("dbmsId", "postgresql", "host", "localhost",
            "port", "5432", "dbName", "shop", "user", "admin", "password", "s3cret-Pa55");
    static final byte[] PHOTO = photo();

    @Inject
    DatabasePreviews previews;

    @Inject
    ArchiveRegistry registry;

    @TempDir
    Path dir;

    /** Replaces the password of {@link #PREVIEW}. */
    volatile String password = PREVIEW.get("password");
    final List<Path> previewFiles = new ArrayList<>();
    final List<AtomicBoolean> closed = new ArrayList<>();
    final CountDownLatch writing = new CountDownLatch(1);
    volatile boolean failing;
    /** The run fails with this one instead of the general failure. */
    volatile Exception failure = new SQLException("failed");
    /** The table whose second record cannot be read, after its large object. */
    volatile String unreadableTable;
    /** The rows of table orders cannot be counted while the structure is read. */
    volatile boolean uncountable;
    /** The archive cannot be closed, because its metadata is invalid. */
    volatile boolean closingFails;
    /** The query ends only when its connection is closed, as with a database that is busy. */
    volatile boolean queryHangs;
    /** After a cancel, deleting the files takes longer than the run may keep a query running. */
    volatile boolean cleanUpIsSlow;
    /** The tables with a large-object column, see {@link PreviewFixtures#createStructure}. */
    volatile String[] photoTables = {};
    /** Whether the first record of each of these tables has a large object. */
    volatile boolean photosStored = true;
    /** Files and folders that cannot be replaced or renamed, as if another program had them open on Windows. */
    final Set<Path> inUse = ConcurrentHashMap.newKeySet();
    /** Listing a folder to delete it fails with an unexpected exception. */
    volatile boolean listingFails;
    /** Called with the new name after each rename, on the run's thread. */
    volatile AfterRename afterRename = renamed -> {
    };
    /** The folder of the target files. */
    Path folder;

    private final List<String> startedPreviews = new ArrayList<>();
    final List<String> startedRuns = new ArrayList<>();
    private final CountDownLatch loading = new CountDownLatch(1);

    @BeforeEach
    void fakes() throws IOException {
        folder = Files.createDirectory(dir.resolve("target"));
        loading.countDown();
        installLoader(loading);
        QuarkusMock.installMockForType(new ArchiveRunWriter() {
            @Override
            void readStructure(ArchiveRun run, Connection connection, Archive archive)
                    throws IOException, SQLException {
                PreviewFixtures.createStructure(archive, photoTables);
                archive.getSchema("public").createTable("orders").getMetaTable()
                        .createMetaColumn("id").setType("INTEGER");
                run.tableStarted(archive.getSchema("public").getTable("orders"), 1, 1);
                if (uncountable) {
                    throw (SQLException) failure;
                }
                run.tablesFinished();
            }

            @Override
            void readRecords(ArchiveRun run, Connection connection, Archive archive)
                    throws IOException, SQLException {
                Schema schema = archive.getSchema("public");
                int position = 0;
                for (Table table : schema.getTables()) {
                    run.tableStarted(table, ++position, schema.getTables().size());
                    writeRecords(table, table.getMetaTable().getName().equals("orders") ? 5 : 3);
                }
                run.notifyProgress(40);
                if (queryHangs) {
                    awaitClosed(connection);
                }
                try {
                    awaitRelease(run);
                } catch (IOException cancelled) {
                    run.readingEnded();
                    if (cleanUpIsSlow) {
                        sleep(ArchiveRuns.CANCEL_TIMEOUT.plusSeconds(1));
                    }
                    throw cancelled;
                }
                if (closingFails) {
                    archive.getMetaData().setDataOwner(null);
                }
                if (failing) {
                    if (failure instanceof IOException io) {
                        throw io;
                    }
                    throw (SQLException) failure;
                }
                run.tablesFinished();
            }
        }, ArchiveRunWriter.class);
        QuarkusMock.installMockForType(new FileMoves() {
            @Override
            public void rename(Path from, Path to) throws IOException {
                refuse(from);
                super.rename(from, to);
                afterRename.renamed(to);
            }

            @Override
            public void replace(Path part, Path target) throws IOException {
                refuse(target);
                super.replace(part, target);
            }

            @Override
            public DirectoryStream<Path> list(Path listed) throws IOException {
                if (listingFails) {
                    throw new IllegalStateException("cannot be listed");
                }
                return super.list(listed);
            }

            private void refuse(Path path) throws IOException {
                if (inUse.contains(path)) {
                    throw new FileSystemException(path.toString(), null, "in use");
                }
            }
        }, FileMoves.class);
    }

    interface AfterRename {
        void renamed(Path renamed) throws IOException;
    }

    private void writeRecords(Table table, int count) throws IOException, SQLException {
        TableRecordRetainer records = table.createTableRecords();
        try (Closeable writer = records::close) {
            writeRecords(records, table.getMetaTable().getName(), count);
        }
    }

    private void writeRecords(TableRecordRetainer records, String table, int count) throws IOException, SQLException {
        for (int r = 0; r < count; r++) {
            if (r == 1 && table.equals(unreadableTable)) {
                throw (SQLException) failure;
            }
            TableRecord record = records.create();
            for (int c = 0; c < record.getCells(); c++) {
                Cell cell = record.getCell(c);
                switch (cell.getMetaColumn().getName()) {
                    case "id" -> cell.setInt(r);
                    case "photo" -> {
                        if (r == 0 && photosStored) {
                            cell.setBytes(PHOTO);
                        }
                    }
                    default -> cell.setString("Ada");
                }
            }
            records.put(record);
        }
    }

    private static void awaitClosed(Connection connection) throws SQLException, IOException {
        try {
            while (!connection.isClosed()) {
                Thread.sleep(10);
            }
        } catch (InterruptedException e) {
            throw new IOException(e);
        }
        throw new SQLException("connection closed", "08003");
    }

    private void awaitRelease(ArchiveRun run) throws IOException {
        try {
            while (!writing.await(10, TimeUnit.MILLISECONDS)) {
                if (run.cancelRequested()) {
                    throw new IOException("cancelled");
                }
            }
        } catch (InterruptedException e) {
            throw new IOException(e);
        }
    }

    private static void sleep(Duration duration) throws IOException {
        try {
            Thread.sleep(duration);
        } catch (InterruptedException e) {
            throw new IOException(e);
        }
    }

    private static byte[] photo() {
        byte[] photo = new byte[10_000];
        new Random(1).nextBytes(photo);
        return photo;
    }

    void installLoader(CountDownLatch released) {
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
                PreviewFixtures.writeStructure(file, photoTables);
                return new Loaded(file, connection);
            }
        }, JdbcPreviewLoader.class);
    }

    @AfterEach
    void endAll() throws Exception {
        writing.countDown();
        for (String run : startedRuns) {
            if (get(run).statusCode() == 200) {
                ArchiveRunFixtures.awaitEnd(run, Duration.ofSeconds(20));
            }
        }
        startedPreviews.forEach(previews::delete);
        registry.closeAll();
    }

    String startRun(Map<String, Object> request) {
        String run = start(request);
        startedRuns.add(run);
        return run;
    }

    String startPreview() {
        Map<String, Object> request = with(new HashMap<>(PREVIEW), "password", password);
        String id = Sessions.authenticated().contentType(ContentType.JSON).body(request)
                .post("/api/database-previews").then().statusCode(202).extract().path("previewId");
        startedPreviews.add(id);
        return id;
    }

    String readyPreview() throws Exception {
        String id = startPreview();
        PreviewFixtures.awaitFinal(previews.find(id).orElseThrow());
        assertReady(id);
        return id;
    }

    void assertReady(String preview) {
        PreviewState.Ready ready = (PreviewState.Ready) previews.find(preview).orElseThrow().state();
        Sessions.authenticated().get("/api/archives/" + ready.archiveId()).then().statusCode(200);
    }

    void assertRefused(Map<String, Object> request, int status) throws IOException {
        post(request).then().statusCode(status).contentType("application/problem+json");
        assertEquals(List.of(), names(folder));
    }

    static void awaitPercent(String run, int percent) throws InterruptedException {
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
    static List<RequestSpecification> withoutSession() {
        return List.of(given(), given().cookie(Sessions.cookieName(), "not-the-secret"));
    }

    static Map<String, Object> with(Map<String, Object> request, String key, Object value) {
        request.put(key, value);
        return request;
    }

    static List<String> names(Path folder) throws IOException {
        try (Stream<Path> files = Files.list(folder)) {
            return files.map(file -> file.getFileName().toString()).sorted().toList();
        }
    }
}
