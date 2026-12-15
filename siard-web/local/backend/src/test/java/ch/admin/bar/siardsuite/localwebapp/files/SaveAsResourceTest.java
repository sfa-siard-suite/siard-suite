package ch.admin.bar.siardsuite.localwebapp.files;

import static ch.admin.bar.siardsuite.localwebapp.support.Sessions.authenticated;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.notNullValue;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import jakarta.inject.Inject;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import ch.admin.bar.siardsuite.localwebapp.recent.RecentFileStore;
import ch.admin.bar.siardsuite.localwebapp.support.MutableClock;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ChangeDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import ch.admin.bar.siardsuite.webcore.archive.MetadataWriter;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.Response;

/**
 * Spec local-web-archive-inspection, requirements "Save as writes a new archive file" and "Save as tells when the
 * file changed meanwhile" (design D6 of the change edit-archive-metadata). Fixtures are copied to a temporary folder.
 */
@QuarkusTest
class SaveAsResourceTest {

    private static final String ARCHIVE_CHANGED = "urn:siard-suite:archive-changed";

    @Inject
    ArchiveRegistry registry;

    @Inject
    RecentFileStore recentFiles;

    @Inject
    MutableClock clock;

    @TempDir
    Path dir;

    private Path source;

    @BeforeEach
    void copyFixture() throws IOException {
        source = copy("sample.siard", "a.siard");
        recentFiles.list().forEach(file -> recentFiles.delete(file.id()));
    }

    @AfterEach
    void closeAll() {
        registry.closeAll();
    }

    // --- Save as writes a new archive file

    @Test
    void saveAsNewFile() throws IOException {
        byte[] sourceBytes = Files.readAllBytes(source);
        String id = open(source);
        clock.advance(Duration.ofSeconds(1));
        Path target = dir.resolve("b.siard");

        String newId = saveAs(id, target, revision(id), null, dbDescription("new description"))
                .then().statusCode(201).body("archiveId", notNullValue()).extract().path("archiveId");

        assertNotEquals(id, newId);
        archive(newId).then().statusCode(200).body("description", equalTo("new description"));
        archive(id).then().statusCode(404);
        assertArrayEquals(sourceBytes, Files.readAllBytes(source), "the source file was changed");
        assertEquals(target.toString(), recentFiles.list().get(0).path());
        assertFalse(Files.exists(part(target)));
        // opening the target again reuses the archive opened by Save as
        open(target.toString()).then().statusCode(201).body("archiveId", equalTo(newId));
    }

    @Test
    void readOnlySourceGivesAWritableCopy() throws IOException {
        // spec archive-metadata-editing, "File the agent may not write": Save is refused, Save as works
        assertTrue(source.toFile().setWritable(false, false), "the fixture could not be made read-only");
        byte[] sourceBytes = Files.readAllBytes(source);
        String id = open(source);
        Path target = dir.resolve("b.siard");

        String newId = saveAs(id, target, revision(id), null, dbDescription("from a read-only file"))
                .then().statusCode(201).extract().path("archiveId");

        archive(newId).then().statusCode(200)
                .body("description", equalTo("from a read-only file"))
                .body("fileWritable", equalTo(true));
        assertTrue(Files.isWritable(target), "the copy is read-only");
        assertArrayEquals(sourceBytes, Files.readAllBytes(source), "the source file was changed");
    }

    @Test
    void existingTargetKeepsItsBytesWhileWriting() throws IOException {
        Path target = copy("sql2008_2_1.siard", "b.siard");
        byte[] targetBytes = Files.readAllBytes(target);
        String id = open(source);
        List<String> seen = new ArrayList<>();
        QuarkusMock.installMockForType(new MetadataWriter() {
            @Override
            public void write(Path file, List<ChangeDto> changes) throws IOException {
                seen.add(file.getFileName() + " " + Files.exists(part(target)) + " "
                        + Arrays.equals(targetBytes, Files.readAllBytes(target)));
                super.write(file, changes);
            }
        }, MetadataWriter.class);

        String newId = saveAs(id, target, revision(id), null, dbDescription("replaced"))
                .then().statusCode(201).extract().path("archiveId");

        assertEquals(List.of("b.siard.part true true"), seen);
        archive(newId).then().body("description", equalTo("replaced"));
        assertFalse(Files.exists(part(target)));
    }

    @Test
    void failedWriteDeletesThePartFileAndKeepsTheTarget() throws IOException {
        Path target = copy("sql2008_2_1.siard", "b.siard");
        byte[] targetBytes = Files.readAllBytes(target);
        byte[] sourceBytes = Files.readAllBytes(source);
        String id = open(source);
        QuarkusMock.installMockForType(new MetadataWriter() {
            @Override
            public void write(Path file, List<ChangeDto> changes) throws IOException {
                Files.write(file, new byte[]{1, 2, 3});
                throw new IOException("write broken off");
            }
        }, MetadataWriter.class);

        saveAs(id, target, revision(id), null, dbDescription("x"))
                .then().statusCode(500).body("cause", equalTo("other")).body("detail", equalTo("write broken off"));

        assertFalse(Files.exists(part(target)));
        assertArrayEquals(targetBytes, Files.readAllBytes(target));
        assertArrayEquals(sourceBytes, Files.readAllBytes(source));
        archive(id).then().statusCode(200);
    }

    @Test
    void sourceStaysOpenIfTheCopyCannotBeOpened() throws IOException {
        Path target = copy("sql2008_2_1.siard", "b.siard");
        byte[] targetBytes = Files.readAllBytes(target);
        String id = open(source);
        QuarkusMock.installMockForType(new MetadataWriter() {
            @Override
            public void write(Path file, List<ChangeDto> changes) throws IOException {
                Files.write(file, new byte[]{1, 2, 3});
            }
        }, MetadataWriter.class);

        saveAs(id, target, revision(id), null, dbDescription("x")).then().statusCode(500).body("cause", notNullValue());

        assertArrayEquals(targetBytes, Files.readAllBytes(target), "the broken copy replaced the target");
        assertFalse(Files.exists(part(target)));
        archive(id).then().statusCode(200);
        assertEquals(1, registry.size());
    }

    @Test
    void withoutChangesTheCopyKeepsItsSiardVersion() throws IOException {
        Path source21 = copy("sql2008_2_1.siard", "old21.siard");
        String id = open(source21);
        Path target = dir.resolve("b.siard");

        saveAs(id, target, revision(id), null, List.of()).then().statusCode(201);

        // siard-api writes the metadata, and so upgrades 2.1 to 2.2, only when a value changed
        assertArrayEquals(Files.readAllBytes(source21), Files.readAllBytes(target));
    }

    @Test
    void unusableTargets() throws IOException {
        Path other = copy("sample.siard", "c.siard");
        String id = open(source);
        String otherId = open(other);
        byte[] sourceBytes = Files.readAllBytes(source);
        byte[] otherBytes = Files.readAllBytes(other);
        String revision = revision(id);

        saveAs(id, "b.siard", revision, null, dbDescription("x")).then().statusCode(400);
        saveAs(id, dir.toString(), revision, null, dbDescription("x")).then().statusCode(400);
        saveAs(id, source.toString(), revision, null, dbDescription("x")).then().statusCode(422);
        saveAs(id, other.toString(), revision, null, dbDescription("x"))
                .then().statusCode(409).body("type", equalTo(ArchiveRegistry.TARGET_OPEN));

        assertArrayEquals(sourceBytes, Files.readAllBytes(source));
        assertArrayEquals(otherBytes, Files.readAllBytes(other));
        archive(id).then().statusCode(200);
        archive(otherId).then().statusCode(200);
        assertEquals(List.of("a.siard", "c.siard"), files());
    }

    @Test
    void siard10IsRefused() throws IOException {
        String id = open(copy("sql1999.siard", "old.siard"));
        Path target = dir.resolve("b.siard");

        saveAs(id, target, revision(id), null, dbDescription("x")).then().statusCode(422);

        assertFalse(Files.exists(target));
        assertFalse(Files.exists(part(target)));
    }

    @Test
    void saveAsNeedsASession() throws IOException {
        String id = open(source);
        Path target = dir.resolve("b.siard");
        Map<String, Object> body = body(target.toString(), revision(id), null, dbDescription("x"));

        given().contentType("application/json").body(body).post(saveAsPath(id)).then().statusCode(401);

        assertFalse(Files.exists(target));
        archive(id).then().statusCode(200);
    }

    // --- Save as tells when the file changed meanwhile

    @Test
    void changedFileNeedsAcceptChanged() throws IOException {
        String id = open(source);
        String revision = revision(id);
        Files.setLastModifiedTime(source, FileTime.fromMillis(Files.getLastModifiedTime(source).toMillis() + 2000));
        Path target = dir.resolve("b.siard");

        saveAs(id, target, revision, null, dbDescription("x"))
                .then().statusCode(409).body("type", equalTo(ARCHIVE_CHANGED));
        assertFalse(Files.exists(target));

        String newId = saveAs(id, target, revision, true, dbDescription("accepted"))
                .then().statusCode(201).extract().path("archiveId");
        archive(newId).then().body("description", equalTo("accepted"));
    }

    private Path copy(String fixture, String name) throws IOException {
        return Files.copy(Path.of(System.getProperty("siard.testfiles"), fixture), dir.resolve(name));
    }

    private List<String> files() throws IOException {
        try (Stream<Path> listing = Files.list(dir)) {
            return listing.map(file -> file.getFileName().toString()).sorted().toList();
        }
    }

    private static Path part(Path target) {
        return target.resolveSibling(target.getFileName() + ".part");
    }

    private static String open(Path file) {
        return open(file.toString()).then().statusCode(201).extract().path("archiveId");
    }

    private static Response open(String path) {
        return authenticated().contentType("application/json").body(Map.of("path", path)).post("/api/archive-files");
    }

    private static Response archive(String id) {
        return authenticated().get("/api/archives/" + id);
    }

    private static String revision(String id) {
        return archive(id).then().statusCode(200).extract().path("revision");
    }

    private static List<Map<String, String>> dbDescription(String value) {
        return List.of(Map.of("path", "", "field", "description", "value", value));
    }

    private static Response saveAs(String id, Path target, String revision, Boolean acceptChangedFile,
                                   List<Map<String, String>> changes) {
        return saveAs(id, target.toString(), revision, acceptChangedFile, changes);
    }

    private static Response saveAs(String id, String target, String revision, Boolean acceptChangedFile,
                                   List<Map<String, String>> changes) {
        return authenticated().contentType("application/json").body(body(target, revision, acceptChangedFile, changes))
                .post(saveAsPath(id));
    }

    private static Map<String, Object> body(String target, String revision, Boolean acceptChangedFile,
                                            List<Map<String, String>> changes) {
        Map<String, Object> body = new HashMap<>();
        body.put("path", target);
        body.put("revision", revision);
        body.put("changes", changes);
        if (acceptChangedFile != null) {
            body.put("acceptChangedFile", acceptChangedFile);
        }
        return body;
    }

    private static String saveAsPath(String id) {
        return "/api/archive-files/" + id + "/save-as";
    }
}
