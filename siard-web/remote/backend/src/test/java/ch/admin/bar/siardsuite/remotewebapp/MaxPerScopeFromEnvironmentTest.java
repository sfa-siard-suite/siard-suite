package ch.admin.bar.siardsuite.remotewebapp;

import ch.admin.bar.siardsuite.remotewebapp.support.Scopes;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

import java.io.IOException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Spec requirement "Container deployment", scenario "Setting through the environment". Runs only in
 * the environmentTest task, which sets SIARD_ARCHIVES_MAX_PER_SCOPE=1.
 */
@QuarkusTest
@Tag("environment")
class MaxPerScopeFromEnvironmentTest {

    @Inject
    ArchiveRegistry registry;

    @AfterEach
    void closeAll() {
        registry.closeAll();
    }

    @Test
    void secondArchiveInOneScopeIsRefused() throws IOException {
        assertEquals("1", System.getenv("SIARD_ARCHIVES_MAX_PER_SCOPE"), "run through the environmentTest task");
        String scope = Scopes.newScope();
        Scopes.registerSample(registry, scope);

        ProblemException refused = assertThrows(ProblemException.class, () -> Scopes.registerSample(registry, scope));
        assertEquals(429, refused.status());
    }
}
