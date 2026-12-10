package ch.admin.bar.siardsuite.webcore.archive;

import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Path;

import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.copy;
import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.get;
import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.newScope;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.emptyOrNullString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec archive-metadata-editing, requirement "Editability of an archive is reported" (design D4, D7 of the
 * change edit-archive-metadata).
 */
@QuarkusTest
class EditabilityTest {

    @Inject
    ArchiveRegistry registry;

    @TempDir
    Path folder;

    private final ArchiveScope scope = newScope();

    @AfterEach
    void closeAll() {
        registry.closeAll();
    }

    @Test
    void editableSiard22Archive() throws IOException {
        String archive = open(copy("sample.siard", folder));

        String first = get(scope, archive).then().statusCode(200)
                .body("formatEditable", equalTo(true))
                .body("fileWritable", equalTo(true))
                .body("fileName", equalTo("sample.siard"))
                .body("revision", not(emptyOrNullString()))
                .extract().path("revision");
        String second = get(scope, archive).then().statusCode(200).extract().path("revision");
        assertEquals(first, second);
    }

    @Test
    void siard10ArchiveIsNotEditable() throws IOException {
        String archive = open(copy("sql1999.siard", folder));

        get(scope, archive).then().statusCode(200).body("formatEditable", equalTo(false));
    }

    @Test
    void readOnlyFileIsNotWritable() throws IOException {
        Path file = copy("sample.siard", folder);
        assertTrue(file.toFile().setWritable(false), "the test needs a read-only file");
        String archive = open(file);

        get(scope, archive).then().statusCode(200)
                .body("formatEditable", equalTo(true))
                .body("fileWritable", equalTo(false));
    }

    @Test
    void requestWithoutSession() throws IOException {
        String archive = open(copy("sample.siard", folder));

        String body = given().get(archive).then().statusCode(401).extract().asString();
        assertFalse(body.contains("revision"), body);
    }

    private String open(Path file) throws IOException {
        return "/api/archives/" + registry.register(scope, file, () -> { }).value();
    }
}
