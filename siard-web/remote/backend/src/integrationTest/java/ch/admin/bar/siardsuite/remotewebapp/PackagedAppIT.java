package ch.admin.bar.siardsuite.remotewebapp;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.net.http.HttpResponse;
import java.util.List;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec requirements "Health and management endpoints" and "No server paths exposed" (startup log),
 * against the packaged app in the production profile.
 */
class PackagedAppIT {

    private static final Pattern VERSION_NUMBER = Pattern.compile("\\d+\\.\\d+");

    private static PackagedApp app;

    @BeforeAll
    static void start() throws Exception {
        app = PackagedApp.start();
    }

    @AfterAll
    static void stop() {
        if (app != null) {
            app.close();
        }
    }

    @Test
    void healthOfAStartedApp() throws Exception {
        for (String path : List.of("/q/health/live", "/q/health/ready")) {
            HttpResponse<String> response = app.get(path);
            assertEquals(200, response.statusCode(), path);
            assertTrue(response.body().replace(" ", "").contains("\"status\":\"UP\""), response.body());
        }
    }

    @Test
    void developmentEndpointsAreNotServed() throws Exception {
        for (String path : List.of("/q/openapi", "/q/swagger-ui", "/q/dev-ui")) {
            assertEquals(404, app.get(path).statusCode(), path);
        }
    }

    @Test
    void healthRevealsNoInternals() throws Exception {
        String body = app.get("/q/health").body();
        assertFalse(body.contains("/") || body.contains("\\"), "path in " + body);
        assertFalse(VERSION_NUMBER.matcher(body).find(), "version number in " + body);
    }

    @Test
    void startupLogContainsNoPath() {
        List<String> paths = List.of(System.getProperty("user.dir"), System.getProperty("java.io.tmpdir"),
                System.getProperty("user.home"));
        for (String line : app.output()) {
            for (String path : paths) {
                assertFalse(line.contains(path), "startup log contains " + path + ": " + line);
            }
        }
    }
}
