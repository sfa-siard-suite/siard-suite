package ch.admin.bar.siardsuite.localwebapp.settings;

import ch.admin.bar.siardsuite.localwebapp.storage.AppDatabase;
import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import ch.admin.bar.siardsuite.localwebapp.support.TempConnectionStoreProfile;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;
import io.restassured.http.ContentType;
import jakarta.inject.Inject;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.sql.SQLException;
import java.sql.Statement;

import static ch.admin.bar.siardsuite.localwebapp.support.Sessions.authenticated;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec requirement "Stored interface language", except the restart (packaged agent). */
@QuarkusTest
@TestProfile(TempConnectionStoreProfile.class)
class SettingsResourceTest {

    @Inject
    AppDatabase database;

    @Inject
    SettingsStore store;

    // the database is shared by all tests of this class; empty the settings before each one
    @BeforeEach
    void resetSettings() throws SQLException {
        synchronized (database) {
            try (Statement statement = database.connection().createStatement()) {
                statement.execute("DELETE FROM settings");
            }
        }
    }

    @Test
    void nothingStoredYet() {
        authenticated().get("/api/settings").then().statusCode(200).body("language", nullValue());
        // the field is sent, not left out
        String body = authenticated().get("/api/settings").then().extract().asString();
        assertTrue(body.contains("\"language\""), "language is present: " + body);
    }

    @Test
    void storeAndReadTheLanguage() {
        putLanguage("{\"language\": \"fr\"}").then().statusCode(204);
        putLanguage("{\"language\": \"it\"}").then().statusCode(204);

        authenticated().get("/api/settings").then().statusCode(200).body("language", is("it"));
    }

    @Test
    void invalidLanguageRejected() {
        store.setLanguage("de");

        for (String body : new String[] {
                "{\"language\": \"es\"}", "{\"language\": \"DE\"}", "{\"language\": \"\"}",
                "{\"language\": null}", "not json"}) {
            putLanguage(body).then().statusCode(400).contentType("application/problem+json");
        }

        authenticated().get("/api/settings").then().statusCode(200).body("language", is("de"));
    }

    @Test
    void settingsRequireASession() {
        store.setLanguage("de");

        String body = given().get("/api/settings")
                .then().statusCode(401).contentType("application/problem+json")
                .extract().asString();
        assertFalse(body.contains("language"), "no language in the body: " + body);
        given().cookie(Sessions.cookieName(), "invalid").contentType(ContentType.JSON)
                .body("{\"language\": \"fr\"}").put("/api/settings/language")
                .then().statusCode(401);
        given().contentType(ContentType.JSON)
                .body("{\"language\": \"fr\"}").put("/api/settings/language")
                .then().statusCode(401);

        authenticated().get("/api/settings").then().statusCode(200).body("language", is("de"));
    }

    private static io.restassured.response.Response putLanguage(String body) {
        return authenticated().contentType(ContentType.JSON).body(body).put("/api/settings/language");
    }
}
