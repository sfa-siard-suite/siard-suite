package ch.admin.bar.siardsuite.remotewebapp.web;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SpaFallbackTest {

    @Test
    void clientRoutesFallBack() {
        assertTrue(SpaFallback.isClientRoute("/some/client/route"));
        assertTrue(SpaFallback.isClientRoute("/launch"));
    }

    @Test
    void ownPathsAndFilesDoNotFallBack() {
        assertFalse(SpaFallback.isClientRoute("/"));
        assertFalse(SpaFallback.isClientRoute("/api"));
        assertFalse(SpaFallback.isClientRoute("/api/archives/x"));
        assertFalse(SpaFallback.isClientRoute("/q/health"));
        assertFalse(SpaFallback.isClientRoute("/no-such-asset.js"));
        assertFalse(SpaFallback.isClientRoute("/assets/index.css"));
    }
}
