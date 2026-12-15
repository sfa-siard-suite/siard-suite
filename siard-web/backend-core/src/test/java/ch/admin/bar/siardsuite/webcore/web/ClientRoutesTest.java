package ch.admin.bar.siardsuite.webcore.web;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ClientRoutesTest {

    @Test
    void clientRoutesFallBack() {
        assertTrue(ClientRoutes.isClientRoute("/some/client/route"));
        assertTrue(ClientRoutes.isClientRoute("/launch"));
        assertTrue(ClientRoutes.isClientRoute("/launcher", "/launch"));
    }

    @Test
    void serverPathsAndFilesDoNotFallBack() {
        assertFalse(ClientRoutes.isClientRoute("/"));
        assertFalse(ClientRoutes.isClientRoute("/api"));
        assertFalse(ClientRoutes.isClientRoute("/api/archives/x"));
        assertFalse(ClientRoutes.isClientRoute("/q/health"));
        assertFalse(ClientRoutes.isClientRoute("/no-such-asset.js"));
        assertFalse(ClientRoutes.isClientRoute("/assets/index.css"));
    }

    @Test
    void appServerPathsDoNotFallBack() {
        assertFalse(ClientRoutes.isClientRoute("/launch", "/launch"));
        assertFalse(ClientRoutes.isClientRoute("/launch/x", "/launch"));
    }
}
