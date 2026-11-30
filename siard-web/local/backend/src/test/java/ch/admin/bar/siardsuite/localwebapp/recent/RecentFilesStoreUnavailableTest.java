package ch.admin.bar.siardsuite.localwebapp.recent;

import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.QuarkusTestProfile;
import io.quarkus.test.junit.TestProfile;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

import static ch.admin.bar.siardsuite.localwebapp.support.Sessions.authenticated;
import static org.junit.jupiter.api.Assertions.assertFalse;

/**
 * Spec scenario "Store cannot be opened": the database's folder would have to be created where a
 * file already is. Its own class, because a test profile applies to the whole class.
 */
@QuarkusTest
@TestProfile(RecentFilesStoreUnavailableTest.BlockedDatabaseProfile.class)
class RecentFilesStoreUnavailableTest {

    static final String BLOCKER = "siard-blocked-db";

    @Test
    void listIs500WithoutAPath() {
        String body = authenticated().get("/api/recent-files")
                .then()
                .statusCode(500)
                .contentType("application/problem+json")
                .extract().asString();
        assertFalse(body.contains(BLOCKER), "no filesystem path in the body: " + body);
    }

    public static class BlockedDatabaseProfile implements QuarkusTestProfile {

        @Override
        public Map<String, String> getConfigOverrides() {
            try {
                Path blocker = Files.createTempFile(BLOCKER, ".txt");
                return Map.of("siard.agent.db", blocker.resolve("siard-suite.db").toString());
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
    }
}
