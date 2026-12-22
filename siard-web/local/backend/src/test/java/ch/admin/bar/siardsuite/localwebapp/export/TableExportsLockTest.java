package ch.admin.bar.siardsuite.localwebapp.export;

import static ch.admin.bar.siardsuite.localwebapp.export.ExportFixtures.awaitEnd;
import static ch.admin.bar.siardsuite.localwebapp.export.ExportFixtures.copy;
import static ch.admin.bar.siardsuite.localwebapp.export.ExportFixtures.open;
import static ch.admin.bar.siardsuite.localwebapp.export.ExportFixtures.start;
import static ch.admin.bar.siardsuite.localwebapp.support.Sessions.authenticated;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;

import jakarta.inject.Inject;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import ch.admin.bar.siardsuite.localwebapp.support.ShortLockTimeoutProfile;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;

/** Spec local-web-table-export, "Archive close waits for the export", with a lock timeout of one second. */
@QuarkusTest
@TestProfile(ShortLockTimeoutProfile.class)
class TableExportsLockTest {

    @Inject
    ArchiveRegistry registry;

    @Inject
    TableExports exports;

    @TempDir
    Path dir;

    @AfterEach
    void tearDown() {
        exports.afterRow(() -> {
        });
        registry.closeAll();
    }

    @Test
    void archiveCloseWaitsForTheExport() throws Exception {
        String archiveId = open(copy(dir, "sample.siard", "a.siard"));
        Path target = Files.createDirectory(dir.resolve("target"));
        ExportFixtures.RowHold hold = new ExportFixtures.RowHold();
        exports.afterRow(hold);
        String exportId = start(archiveId, target).then().statusCode(202).extract().path("exportId");
        hold.awaitHeld();

        authenticated().delete("/api/archives/" + archiveId).then().statusCode(503);
        hold.release();

        assertInstanceOf(ExportState.Done.class, awaitEnd(exports.find(archiveId, exportId).orElseThrow()));
        assertTrue(Files.exists(target.resolve("SampleSchema/TSIMPLE.html")));
        authenticated().delete("/api/archives/" + archiveId).then().statusCode(204);
    }
}
