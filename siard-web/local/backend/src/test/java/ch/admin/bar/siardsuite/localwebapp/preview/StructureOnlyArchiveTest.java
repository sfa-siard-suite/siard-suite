package ch.admin.bar.siardsuite.localwebapp.preview;

import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import ch.admin.bar.siardsuite.localwebapp.web.LocalScopeResolver;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveId;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertFalse;

/**
 * Design D2 of add-local-web-database-preview: an archive written with metadata only, as
 * MetaDataFromDb leaves it, is closed and registered read-only, then browsed like any archive.
 */
@QuarkusTest
class StructureOnlyArchiveTest {

    @Inject
    ArchiveRegistry registry;

    @Inject
    LocalScopeResolver scopes;

    @TempDir
    Path dir;

    @AfterEach
    void closeAll() {
        registry.closeAll();
    }

    @Test
    void closedMetadataOnlyArchiveIsBrowsableAndReleasedOnClose() throws Exception {
        Path file = dir.resolve("preview.siard");
        PreviewFixtures.writeStructure(file);

        ArchiveId archiveId = registry.register(scopes.scope(), file, () -> deleteQuietly(file));

        given().cookie(Sessions.cookieName(), Sessions.cookieValue())
                .get("/api/archives/" + archiveId.value() + "/schemas/0")
                .then().statusCode(200)
                .body("name", equalTo("public"))
                .body("tables.name", contains("customer"))
                .body("tables[0].columnCount", equalTo(2));
        given().cookie(Sessions.cookieName(), Sessions.cookieValue())
                .get("/api/archives/" + archiveId.value() + "/schemas/0/tables/0")
                .then().statusCode(200)
                .body("columns.name", contains("id", "name"));

        registry.close(scopes.scope(), archiveId);
        assertFalse(Files.exists(file));
    }

    private static void deleteQuietly(Path file) {
        try {
            Files.deleteIfExists(file);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
