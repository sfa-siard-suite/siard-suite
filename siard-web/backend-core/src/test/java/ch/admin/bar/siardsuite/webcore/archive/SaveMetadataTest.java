package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ChangeDto;
import ch.admin.bar.siardsuite.webcore.error.ProblemDetail;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.path.json.JsonPath;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.DisabledOnOs;
import org.junit.jupiter.api.condition.EnabledOnOs;
import org.junit.jupiter.api.condition.OS;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.channels.SeekableByteChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.FileTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.copy;
import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.get;
import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.newScope;
import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.post;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec archive-metadata-editing, requirements "Save writes the changes into the archive file", "Save refuses a
 * changed file" and "Save errors name their cause" (design D3, D5, D15 of the change edit-archive-metadata).
 */
@QuarkusTest
class SaveMetadataTest {

    private static final String COLUMN = "/schemas/0/tables/0/columns/0";

    @Inject
    ArchiveRegistry registry;

    @TempDir
    Path folder;

    private final ArchiveScope scope = newScope();
    private final AtomicInteger releases = new AtomicInteger();

    @AfterEach
    void closeAll() {
        registry.closeAll();
    }

    // --- Save writes the changes into the archive file

    @Test
    void saveColumnDescription() throws IOException {
        Path file = copy("sample.siard", folder);
        String archive = open(file);
        String table = archive + "/schemas/0/tables/0";
        String revision = revision(archive);
        JsonPath tableBefore = get(scope, table).then().statusCode(200).extract().jsonPath();
        JsonPath archiveBefore = get(scope, archive).then().statusCode(200).extract().jsonPath();

        String saved = save(archive, revision, change(COLUMN, "description", "Primary key"))
                .then().statusCode(200).extract().path("revision");

        assertNotEquals(revision, saved);
        assertEquals(saved, revision(archive));
        JsonPath tableAfter = get(scope, table).then().statusCode(200).extract().jsonPath();
        assertEquals("Primary key", tableAfter.getString("columns[0].description"));
        Map<String, Object> columnBefore = tableBefore.getMap("columns[0]");
        Map<String, Object> columnAfter = tableAfter.getMap("columns[0]");
        columnBefore.remove("description");
        columnAfter.remove("description");
        assertEquals(columnBefore, columnAfter);
        assertEquals(tableBefore.getList("columns").subList(1, tableBefore.getList("columns").size()),
                tableAfter.getList("columns").subList(1, tableAfter.getList("columns").size()));
        Map<String, Object> archiveAfter = get(scope, archive).then().extract().jsonPath().getMap("");
        Map<String, Object> archiveWas = archiveBefore.getMap("");
        archiveAfter.remove("revision");
        archiveWas.remove("revision");
        assertEquals(archiveWas, archiveAfter);

        registry.closeAll();
        Archive reopened = ArchiveImpl.newInstance();
        reopened.openReadOnly(file.toFile());
        try {
            assertEquals("Primary key",
                    reopened.getSchemas().get(0).getTables().get(0).getMetaTable().getMetaColumns().get(0).getDescription());
        } finally {
            reopened.close();
        }
    }

    @Test
    void rowsAreReadAfterSaving() throws IOException {
        String archive = open(copy("sample.siard", folder));
        String rows = archive + "/schemas/0/tables/0/rows";
        get(scope, rows).then().statusCode(200);

        save(archive, revision(archive), change("", "description", "after")).then().statusCode(200);

        get(scope, rows).then().statusCode(200).body("rows", not(hasSize(0)));
    }

    @Test
    void invalidChangesChangeNothing() throws IOException {
        Path file = copy("sample.siard", folder);
        String archive = open(file);
        String revision = revision(archive);
        byte[] before = Files.readAllBytes(file);

        for (Map<String, String> change : List.of(change("", "archivalDate", "2020-01-01"),
                change("/schemas/9", "description", "x"), change("", "dbName", " "))) {
            save(archive, revision, change).then().statusCode(422)
                    .contentType(startsWith(ProblemDetail.MEDIA_TYPE));
        }
        assertArrayEquals(before, Files.readAllBytes(file));
    }

    @Test
    void siard10ArchiveIsRefused() throws IOException {
        Path file = copy("sql1999.siard", folder);
        String archive = open(file);
        byte[] before = Files.readAllBytes(file);

        save(archive, revision(archive), change("", "description", "x")).then().statusCode(422);
        assertArrayEquals(before, Files.readAllBytes(file));
    }

    @Test
    void readOnlyFileIsRefused() throws IOException {
        Path file = copy("sample.siard", folder);
        String archive = open(file);
        String revision = revision(archive);
        assertTrue(file.toFile().setWritable(false), "the test needs a read-only file");
        byte[] before = Files.readAllBytes(file);

        save(archive, revision, change("", "description", "x")).then().statusCode(422)
                .body("cause", equalTo(SaveFailures.READ_ONLY));
        assertArrayEquals(before, Files.readAllBytes(file));
        get(scope, archive).then().statusCode(200);
    }

    @Test
    void saveWithoutSession() throws IOException {
        Path file = copy("sample.siard", folder);
        String archive = open(file);
        String revision = revision(archive);
        byte[] before = Files.readAllBytes(file);

        given().contentType("application/json").body(body(revision, change("", "description", "x")))
                .post(archive + "/metadata").then().statusCode(401);
        assertArrayEquals(before, Files.readAllBytes(file));
    }

    @Test
    void writeAndReopenFail() throws IOException {
        Path file = copy("sample.siard", folder);
        String archive = open(file);
        QuarkusMock.installMockForType(new MetadataWriter() {
            @Override
            public void write(Path target, List<ChangeDto> changes) throws IOException {
                Files.write(target, new byte[]{1, 2, 3}, StandardOpenOption.TRUNCATE_EXISTING);
                throw new IOException("write broken off");
            }
        }, MetadataWriter.class);

        save(archive, revision(archive), change("", "description", "x")).then().statusCode(500)
                .body("type", equalTo(SaveFailures.ARCHIVE_NOT_REOPENED))
                .body("cause", equalTo(SaveFailures.OTHER));

        get(scope, archive).then().statusCode(404);
        assertEquals(1, releases.get());
    }

    // --- Save refuses a changed file

    @Test
    void changedFileIsRefused() throws IOException {
        Path file = copy("sample.siard", folder);
        String archive = open(file);
        String revision = revision(archive);
        Files.setLastModifiedTime(file, FileTime.fromMillis(Files.getLastModifiedTime(file).toMillis() + 60_000));
        byte[] before = Files.readAllBytes(file);

        save(archive, revision, change("", "description", "x")).then().statusCode(409)
                .body("type", equalTo(SaveFailures.ARCHIVE_CHANGED));
        assertArrayEquals(before, Files.readAllBytes(file));
    }

    @Test
    void secondSaveWithOldRevisionIsRefused() throws IOException {
        String archive = open(copy("sample.siard", folder));
        String revision = revision(archive);
        save(archive, revision, change("", "description", "A")).then().statusCode(200);

        save(archive, revision, change("/schemas/0/tables/0", "description", "B")).then().statusCode(409)
                .body("type", equalTo(SaveFailures.ARCHIVE_CHANGED));
        get(scope, archive).then().body("description", equalTo("A"));
        get(scope, archive + "/schemas/0/tables/0").then().body("description", not(equalTo("B")));
    }

    @Test
    void conflictCheckNeedsSession() throws IOException {
        Path file = copy("sample.siard", folder);
        String archive = open(file);
        String revision = revision(archive);
        Files.setLastModifiedTime(file, FileTime.fromMillis(Files.getLastModifiedTime(file).toMillis() + 60_000));
        byte[] before = Files.readAllBytes(file);

        given().contentType("application/json").body(body(revision, change("", "description", "x")))
                .post(archive + "/metadata").then().statusCode(401);
        assertArrayEquals(before, Files.readAllBytes(file));
    }

    // --- Save errors name their cause

    @Test
    @DisabledOnOs(value = OS.WINDOWS,
            disabledReason = "Windows refuses to delete a file that is open, and the registry holds the archive open")
    void missingFile() throws IOException {
        Path file = copy("sample.siard", folder);
        String archive = open(file);
        String revision = revision(archive);
        Files.delete(file);

        save(archive, revision, change("", "description", "x")).then().statusCode(500)
                .body("cause", equalTo(SaveFailures.MISSING));
        assertFalse(Files.exists(file));
    }

    @Test
    void otherErrorCarriesSystemText() throws IOException {
        String archive = open(copy("sample.siard", folder));
        QuarkusMock.installMockForType(new MetadataWriter() {
            @Override
            public void write(Path target, List<ChangeDto> changes) throws IOException {
                throw new IOException("the system's text");
            }
        }, MetadataWriter.class);

        save(archive, revision(archive), change("", "description", "x")).then().statusCode(500)
                .body("type", equalTo("about:blank"))
                .body("cause", equalTo(SaveFailures.OTHER))
                .body("detail", equalTo("the system's text"));
        // the file was reopened, so the archive is still open
        get(scope, archive).then().statusCode(200);
    }

    @Test
    void errorsNeedSession() throws IOException {
        Path file = copy("sample.siard", folder);
        String archive = open(file);
        String revision = revision(archive);
        // with a session the save would fail with the cause read-only; without one nothing of it may show
        assertTrue(file.toFile().setWritable(false), "the test needs a read-only file");

        given().contentType("application/json").body(body(revision, change("", "description", "x")))
                .post(archive + "/metadata").then().statusCode(401)
                .body("cause", nullValue())
                .body("detail", nullValue());
    }

    /** Another program holds the file open without sharing write access, as Windows programs do. */
    @Test
    @EnabledOnOs(OS.WINDOWS)
    void fileInUse() throws IOException {
        Path file = copy("sample.siard", folder);
        String archive = open(file);
        String revision = revision(archive);
        byte[] before = Files.readAllBytes(file);

        try (SeekableByteChannel holder = Files.newByteChannel(file,
                Set.of(StandardOpenOption.READ, com.sun.nio.file.ExtendedOpenOption.NOSHARE_WRITE))) {
            save(archive, revision, change("", "description", "x")).then().statusCode(500)
                    .body("cause", equalTo(SaveFailures.IN_USE));
        }
        assertArrayEquals(before, Files.readAllBytes(file));
        get(scope, archive).then().statusCode(200);
    }

    private String open(Path file) throws IOException {
        return "/api/archives/" + registry.register(scope, file, releases::incrementAndGet).value();
    }

    private String revision(String archive) {
        return get(scope, archive).then().statusCode(200).extract().path("revision");
    }

    private io.restassured.response.Response save(String archive, String revision, Map<String, String> change) {
        return post(scope, archive + "/metadata", body(revision, change));
    }

    private static Map<String, Object> body(String revision, Map<String, String> change) {
        return Map.of("revision", revision, "changes", List.of(change));
    }

    private static Map<String, String> change(String path, String field, String value) {
        return Map.of("path", path, "field", field, "value", value);
    }
}
