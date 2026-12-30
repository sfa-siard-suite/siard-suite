package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.Cell;
import ch.admin.bar.siard2.api.TableRecord;
import ch.admin.bar.siard2.api.TableRecordDispenser;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import io.restassured.specification.RequestSpecification;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledOnOs;
import org.junit.jupiter.api.condition.OS;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.RUNS;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.awaitState;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.get;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.post;
import static ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunFixtures.request;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeFalse;

/**
 * Spec local-web-archive-run: "Large objects in a folder of their own", "An existing folder for large objects is
 * replaced only when confirmed" and "A complete archive is kept when the old one cannot be replaced".
 */
@QuarkusTest
class ArchiveRunLobFolderTest extends ArchiveRunTestBase {

    private static final String PHOTO_FILE = "public/customer/photo/record0.bin";

    @BeforeEach
    void customerHasPhotos() {
        photoTables = new String[]{"customer"};
    }

    // --- Large objects in a folder of their own

    @Test
    void folderNextToTheArchiveFile() throws Exception {
        Path target = folder.resolve("My Archive.siard");

        String run = runToEnd(lobRequest(target));

        assertSaved(run, target, folder.resolve("My Archive_lobs"));
        assertEquals(List.of("My Archive.siard", "My Archive_lobs"), names(folder));
        assertArrayEquals(PHOTO, Files.readAllBytes(folder.resolve("My Archive_lobs").resolve(PHOTO_FILE)));
        assertEquals(List.of("record0.bin"), names(folder.resolve("My Archive_lobs/public/customer/photo")));
        assertArchive(target, URI.create("../My%20Archive_lobs/"));

        Path moved = Files.createDirectory(dir.resolve("moved"));
        Files.move(target, moved.resolve("My Archive.siard"));
        Files.move(folder.resolve("My Archive_lobs"), moved.resolve("My Archive_lobs"));
        assertArchive(moved.resolve("My Archive.siard"), URI.create("../My%20Archive_lobs/"));
    }

    @Test
    void anotherFolder() throws Exception {
        Path parentFolder = createParentFolder("Large Objects Zürich");
        Path target = folder.resolve("mydb.siard");

        String run = runToEnd(with(lobRequest(target), "lobParentFolder", parentFolder.toString()));

        assertSaved(run, target, parentFolder.resolve("mydb_lobs"));
        assertEquals(List.of("mydb.siard"), names(folder));
        assertEquals(List.of("mydb_lobs", "notes.txt"), names(parentFolder));
        assertEquals("notes", Files.readString(parentFolder.resolve("notes.txt")));
        assertArrayEquals(PHOTO, Files.readAllBytes(parentFolder.resolve("mydb_lobs").resolve(PHOTO_FILE)));
        URI named = assertArchive(target, null);
        assertEquals("file", named.getScheme());
        assertEquals(parentFolder.resolve("mydb_lobs"), Path.of(named));
        assertTrue(named.toString().chars().allMatch(c -> c < 0x80), named.toString());
    }

    @Test
    void noLargeObjectColumn() throws Exception {
        photoTables = new String[]{};
        // not asked about either, because nothing is written to it
        Files.createDirectory(folder.resolve("mydb_lobs"));
        Path target = folder.resolve("mydb.siard");

        String run = runToEnd(lobRequest(target));

        assertSaved(run, target, null);
        assertEquals(List.of("mydb.siard", "mydb_lobs"), names(folder));
        Archive archive = open(target);
        try {
            assertNull(archive.getMetaData().getLobFolder());
        } finally {
            archive.close();
        }
    }

    @Test
    void noLargeObjectStored() throws Exception {
        photosStored = false;
        Path target = folder.resolve("mydb.siard");

        String run = runToEnd(lobRequest(target));

        assertSaved(run, target, null);
        assertEquals(List.of("mydb.siard"), names(folder));
        // the folder is set before the first record, when it is not known yet whether there is a large object
        Archive archive = open(target);
        try {
            assertEquals(URI.create("../mydb_lobs/"), archive.getMetaData().getLobFolder());
        } finally {
            archive.close();
        }
    }

    @Test
    void namesNotAllowedInFileNames() throws Exception {
        photoTables = new String[]{"a/b:c", "..", "a_b_c"};
        Path target = folder.resolve("mydb.siard");

        runToEnd(lobRequest(target));

        assertEquals(List.of("mydb.siard", "mydb_lobs"), names(folder));
        assertEquals(List.of("public"), names(folder.resolve("mydb_lobs")));
        assertEquals(List.of("__", "a_b_c", "a_b_c_2"), names(folder.resolve("mydb_lobs/public")));
        assertEquals(List.of("target"), names(dir).stream().filter(name -> !name.startsWith("preview")).toList());
    }

    @Test
    void chosenFolderMissingOrReadOnly() throws Exception {
        String preview = readyPreview();
        Map<String, Object> request = lobRequest(preview, folder.resolve("mydb.siard"));
        post(with(request, "lobParentFolder", dir.resolve("missing").toString()))
                .then().statusCode(422).body("type", equalTo(ArchiveRuns.LOB_FOLDER_NOT_WRITABLE));
        assertEquals(List.of(), names(folder));
        assertReady(preview);

        // Windows has no read-only folders
        assumeFalse(File.separatorChar == '\\', "POSIX permissions");
        Path parentFolder = createParentFolder("read-only");
        assertTrue(parentFolder.toFile().setWritable(false, false));
        try {
            assumeFalse(Files.isWritable(parentFolder), "running as a user who can write everywhere");
            post(with(request, "lobParentFolder", parentFolder.toString()))
                    .then().statusCode(422).body("type", equalTo(ArchiveRuns.LOB_FOLDER_NOT_WRITABLE));
        } finally {
            parentFolder.toFile().setWritable(true, true);
        }
        assertEquals(List.of(), names(folder));
    }

    @Test
    void largeObjectsWithoutASession() throws Exception {
        Path parentFolder = createParentFolder("lobs");
        Map<String, Object> request =
                with(lobRequest(readyPreview(), folder.resolve("mydb.siard")),
                        "lobParentFolder", parentFolder.toString());
        for (RequestSpecification withoutSession : withoutSession()) {
            withoutSession.contentType(ContentType.JSON).body(request).post(RUNS).then().statusCode(401);
        }
        assertEquals(List.of("notes.txt"), names(parentFolder));
    }

    // --- An existing folder for large objects is replaced only when confirmed

    @Test
    void folderExists() throws Exception {
        Path old = oldFolder(PHOTO_FILE);
        String preview = readyPreview();
        Map<String, Object> request = lobRequest(preview, folder.resolve("mydb.siard"));

        post(request).then().statusCode(409).body("type", equalTo(ArchiveRuns.LOB_FOLDER_EXISTS))
                .body("detail", equalTo(folder.resolve("mydb_lobs").toString()));
        for (RequestSpecification withoutSession : withoutSession()) {
            withoutSession.contentType(ContentType.JSON).body(request).post(RUNS)
                    .then().statusCode(401).body(not(containsString("mydb_lobs")));
        }

        assertEquals("old", Files.readString(old));
        assertEquals(List.of("mydb_lobs"), names(folder));
        assertReady(preview);
    }

    @Test
    void savingOnlyTheMetadataLeavesTheFolder() throws Exception {
        Path old = oldFolder(PHOTO_FILE);
        Path target = folder.resolve("mydb.siard");

        String run = runToEnd(with(request(readyPreview(), "metadata", target), "storeLobsExternally", true));

        assertSaved(run, target, null);
        assertEquals("old", Files.readString(old));
        assertEquals(List.of("mydb.siard", "mydb_lobs"), names(folder));
    }

    @Test
    void folderIsReplaced() throws Exception {
        Path old = oldFolder("old.bin");
        Path target = folder.resolve("mydb.siard");
        String run = startRun(with(lobRequest(target), "replaceLobFolder", true));
        awaitPercent(run, 40);
        assertEquals("old", Files.readString(old));
        assertEquals(List.of("old.bin"), names(folder.resolve("mydb_lobs")));

        writing.countDown();
        awaitState(run, "done");

        assertSaved(run, target, folder.resolve("mydb_lobs"));
        assertEquals(List.of("mydb.siard", "mydb_lobs"), names(folder));
        assertEquals(List.of("public"), names(folder.resolve("mydb_lobs")));
        assertArchive(target, URI.create("../mydb_lobs/"));
    }

    @Test
    void replacedFolderIsDeletedWhenNoLargeObjectIsStored() throws Exception {
        photosStored = false;
        oldFolder("old.bin");
        Path target = folder.resolve("mydb.siard");

        String run = runToEnd(with(lobRequest(target), "replaceLobFolder", true));

        assertSaved(run, target, null);
        assertEquals(List.of("mydb.siard"), names(folder));
    }

    @Test
    void leftoversOfACrashAreReplaced() throws Exception {
        Files.writeString(folder.resolve("mydb.siard.part"), "half");
        Files.writeString(Files.createDirectory(folder.resolve("mydb_lobs.part")).resolve("record9.bin"), "half");
        Path target = folder.resolve("mydb.siard");

        runToEnd(lobRequest(target));

        assertEquals(List.of("mydb.siard", "mydb_lobs"), names(folder));
        assertEquals(List.of("public"), names(folder.resolve("mydb_lobs")));
    }

    @Test
    void cancelledOrFailedReplacement() throws Exception {
        Path old = oldFolder("old.bin");
        String preview = readyPreview();
        Map<String, Object> request =
                with(lobRequest(preview, folder.resolve("mydb.siard")), "replaceLobFolder", true);

        String cancelled = startRun(request);
        awaitPercent(cancelled, 40);
        assertTrue(Files.exists(folder.resolve("mydb_lobs.part").resolve(PHOTO_FILE)));
        cancel(cancelled);
        awaitState(cancelled, "cancelled");
        assertOnlyOldFolder(old);

        failing = true;
        writing.countDown();
        awaitState(startRun(request), "failed");
        assertOnlyOldFolder(old);
    }

    private void assertOnlyOldFolder(Path old) throws IOException {
        assertEquals(List.of("mydb_lobs"), names(folder));
        assertEquals(List.of("old.bin"), names(folder.resolve("mydb_lobs")));
        assertEquals("old", Files.readString(old));
    }

    @Test
    void folderAppearsAfterTheStart() throws Exception {
        String run = startRun(lobRequest(folder.resolve("mydb.siard")));
        awaitPercent(run, 40);
        Path otherProgramsFile = oldFolder("other.bin");

        writing.countDown();
        awaitState(run, "done");

        assertSaved(run, folder.resolve("mydb_2.siard"), folder.resolve("mydb_2_lobs"));
        assertEquals("old", Files.readString(otherProgramsFile));
        assertEquals(List.of("mydb_2.siard", "mydb_2_lobs", "mydb_lobs"), names(folder));
        assertArchive(folder.resolve("mydb_2.siard"), URI.create("../mydb_2_lobs/"));
    }

    @Test
    void otherContentInTheChosenFolder() throws Exception {
        Path parentFolder = createParentFolder("lobs");
        Files.writeString(Files.createDirectory(parentFolder.resolve("other_lobs")).resolve("a.bin"), "a");
        String run = startRun(with(lobRequest(folder.resolve("mydb.siard")),
                "lobParentFolder", parentFolder.toString()));
        awaitPercent(run, 40);
        assertTrue(Files.exists(parentFolder.resolve("mydb_lobs.part").resolve(PHOTO_FILE)));

        cancel(run);
        awaitState(run, "cancelled");

        assertEquals(List.of("notes.txt", "other_lobs"), names(parentFolder));
        assertEquals("notes", Files.readString(parentFolder.resolve("notes.txt")));
        assertEquals("a", Files.readString(parentFolder.resolve("other_lobs/a.bin")));
        assertEquals(List.of(), names(folder));
    }

    @Test
    void fileHasTheFoldersName() throws Exception {
        Path file = Files.writeString(folder.resolve("mydb_lobs"), "a file");

        post(with(lobRequest(folder.resolve("mydb.siard")), "replaceLobFolder", true))
                .then().statusCode(422).body("type", equalTo(ArchiveRuns.LOB_FOLDER_NOT_WRITABLE));

        assertEquals("a file", Files.readString(file));
        assertEquals(List.of("mydb_lobs"), names(folder));
    }

    // --- A complete archive is kept when the old one cannot be replaced

    @Test
    void oldArchiveIsInUse() throws Exception {
        inUse.add(folder.resolve("mydb.siard"));

        assertSavedAs(replaceOldArchive(), "mydb_2");

        assertOldArchive();
        assertEquals(List.of("mydb.siard", "mydb_2.siard", "mydb_2_lobs", "mydb_lobs"), names(folder));
    }

    @Test
    void oldFolderIsInUse() throws Exception {
        inUse.add(folder.resolve("mydb_lobs"));

        assertSavedAs(replaceOldArchive(), "mydb_2");

        assertOldArchive();
        assertEquals(List.of("mydb.siard", "mydb_2.siard", "mydb_2_lobs", "mydb_lobs"), names(folder));
    }

    @Test
    void freeNameIsTaken() throws Exception {
        inUse.add(folder.resolve("mydb.siard"));
        Files.writeString(Files.createDirectory(folder.resolve("mydb_2_lobs")).resolve("b.bin"), "b");

        assertSavedAs(replaceOldArchive(), "mydb_3");

        assertOldArchive();
        assertEquals("b", Files.readString(folder.resolve("mydb_2_lobs/b.bin")));
        assertEquals(List.of("mydb.siard", "mydb_2_lobs", "mydb_3.siard", "mydb_3_lobs", "mydb_lobs"),
                names(folder));
    }

    @Test
    void anotherFoldersArchiveIsInUse() throws Exception {
        Path parentFolder = createParentFolder("lobs");
        Path target = Files.writeString(folder.resolve("mydb.siard"), "older archive");
        inUse.add(target);

        String run = runToEnd(with(lobRequest(target), "lobParentFolder", parentFolder.toString()));

        assertSaved(run, folder.resolve("mydb_2.siard"), parentFolder.resolve("mydb_2_lobs"));
        assertEquals(List.of("mydb_2_lobs", "notes.txt"), names(parentFolder));
        assertEquals(parentFolder.resolve("mydb_2_lobs"), Path.of(assertArchive(folder.resolve("mydb_2.siard"), null)));
    }

    @Test
    void metadataFileIsInUse() throws Exception {
        Path target = Files.writeString(folder.resolve("mydb.siard"), "older archive");
        inUse.add(target);

        String run = runToEnd(request(readyPreview(), "metadata", target));

        assertSaved(run, folder.resolve("mydb_2.siard"), null);
        assertEquals("older archive", Files.readString(target));
        assertEquals(List.of("mydb.siard", "mydb_2.siard"), names(folder));
        open(folder.resolve("mydb_2.siard")).close();
    }

    @Test
    @EnabledOnOs(OS.WINDOWS)
    void oldArchiveIsReallyOpen() throws Exception {
        Path target = Files.writeString(folder.resolve("mydb.siard"), "older archive");
        // unlike Files.newInputStream, it keeps others from replacing the file
        try (InputStream open = new FileInputStream(target.toFile())) {
            assertSavedAs(runToEnd(lobRequest(target)), "mydb_2");
        }
        assertEquals("older archive", Files.readString(target));
        assertEquals(List.of("mydb.siard", "mydb_2.siard", "mydb_2_lobs"), names(folder));
    }

    @Test
    @EnabledOnOs(OS.WINDOWS)
    void replacedFolderCannotBeDeleted() throws Exception {
        oldFolder("old.bin");
        Path target = folder.resolve("mydb.siard");
        Path renamedFolder = folder.resolve("mydb_lobs.old");
        AtomicReference<InputStream> open = new AtomicReference<>();
        // opened only now: with an open file in it, Windows would not have renamed the folder
        afterRename = renamed -> {
            if (renamed.equals(renamedFolder)) {
                open.set(new FileInputStream(renamedFolder.resolve("old.bin").toFile()));
            }
        };
        try {
            String run = runToEnd(with(lobRequest(target), "replaceLobFolder", true));

            assertNotNull(open.get(), "the old folder was not renamed");
            assertSaved(run, target, folder.resolve("mydb_lobs"));
            assertArchive(target, URI.create("../mydb_lobs/"));
            assertEquals(List.of("mydb.siard", "mydb_lobs", "mydb_lobs.old"), names(folder));
            assertEquals(List.of("public"), names(folder.resolve("mydb_lobs")));
            assertEquals(List.of("old.bin"), names(renamedFolder));
        } finally {
            // Windows could not delete the temporary folder otherwise
            if (open.get() != null) {
                open.get().close();
            }
        }
        assertEquals("old", Files.readString(renamedFolder.resolve("old.bin")));
    }

    private String replaceOldArchive() throws Exception {
        oldFolder("old.bin");
        Files.writeString(folder.resolve("mydb.siard"), "older archive");
        return runToEnd(with(lobRequest(folder.resolve("mydb.siard")), "replaceLobFolder", true));
    }

    private void assertOldArchive() throws IOException {
        assertEquals("older archive", Files.readString(folder.resolve("mydb.siard")));
        assertEquals(List.of("old.bin"), names(folder.resolve("mydb_lobs")));
        assertEquals("old", Files.readString(folder.resolve("mydb_lobs/old.bin")));
    }

    private void assertSavedAs(String run, String name) throws IOException {
        Path file = folder.resolve(name + ".siard");
        assertSaved(run, file, folder.resolve(name + "_lobs"));
        get(run).then().body("requestedPath", equalTo(folder.resolve("mydb.siard").toString()));
        assertArchive(file, URI.create("../" + name + "_lobs/"));
        // spec "Different name is not disclosed without a session"
        given().get(RUNS + "/" + run).then().statusCode(401).body(not(containsString(name)));
    }

    private Map<String, Object> lobRequest(Path target) throws Exception {
        return lobRequest(readyPreview(), target);
    }

    private static Map<String, Object> lobRequest(String preview, Path target) {
        return with(request(preview, "full", target), "storeLobsExternally", true);
    }

    private String runToEnd(Map<String, Object> request) throws Exception {
        writing.countDown();
        String run = startRun(request);
        awaitState(run, "done");
        return run;
    }

    private Path createParentFolder(String name) throws IOException {
        Path parentFolder = Files.createDirectory(dir.resolve(name));
        Files.writeString(parentFolder.resolve("notes.txt"), "notes");
        return parentFolder;
    }

    /** Creates {@code mydb_lobs} next to the target with one file. */
    private Path oldFolder(String file) throws IOException {
        Path old = folder.resolve("mydb_lobs").resolve(file);
        Files.createDirectories(old.getParent());
        return Files.writeString(old, "old");
    }

    private static void assertSaved(String run, Path file, Path lobFolder) {
        get(run).then().body("path", equalTo(file.toString()))
                .body("writtenLobFolder", lobFolder == null ? nullValue() : equalTo(lobFolder.toString()));
    }

    /** Reads the large object through siard-api and returns the folder the archive names. */
    private static URI assertArchive(Path file, URI lobFolder) throws IOException {
        Archive archive = open(file);
        try {
            URI named = archive.getMetaData().getLobFolder();
            if (lobFolder != null) {
                assertEquals(lobFolder, named);
            }
            TableRecordDispenser records = archive.getSchema("public").getTable("customer").openTableRecords();
            assertArrayEquals(PHOTO, cell(records.get(), "photo").getBytes());
            records.close();
            assertFalse(named.toString().contains(".part"));
            return named;
        } finally {
            archive.close();
        }
    }

    private static Cell cell(TableRecord record, String column) throws IOException {
        for (int c = 0; c < record.getCells(); c++) {
            if (record.getCell(c).getMetaColumn().getName().equals(column)) {
                return record.getCell(c);
            }
        }
        throw new AssertionError("no column " + column);
    }

    private static Archive open(Path file) throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.openReadOnly(file.toFile());
        return archive;
    }

    private static void cancel(String run) {
        Sessions.authenticated().delete(RUNS + "/" + run)
                .then().statusCode(204);
    }
}
