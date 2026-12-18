package ch.admin.bar.siardsuite.localwebapp;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.net.http.HttpResponse;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Spec scenario "Language survives a restart". */
class LanguageRestartIT {

    @TempDir
    Path dir;

    @Test
    void languageSurvivesARestart() throws Exception {
        // a later -D wins over PackagedAgent's own temp database, so both starts share this one
        String database = "-Dsiard.agent.db=" + dir.resolve("siard-suite.db");

        try (PackagedAgent first = PackagedAgent.start(database)) {
            HttpResponse<String> stored = first.putJson("/api/settings/language", "{\"language\": \"de\"}",
                    first.sessionCookie());
            assertEquals(204, stored.statusCode());
        }

        try (PackagedAgent second = PackagedAgent.start(database)) {
            HttpResponse<String> response = second.get("/api/settings", "Cookie", second.sessionCookie());
            assertEquals(200, response.statusCode());
            assertEquals("de", new ObjectMapper().readTree(response.body()).path("language").asText());
        }
    }
}
