package ch.admin.bar.siardsuite.localwebapp.preview;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec "Start a database preview", scenario "Malformed request", and the password's rendering. */
class PreviewRequestTest {

    @ParameterizedTest
    @CsvSource(nullValues = "null", value = {
            "nosuchdb, localhost, 5432, shop, admin, unknown dbmsId",
            "access, localhost, 5432, shop, admin, unknown dbmsId",
            "postgresql, ' ', 5432, shop, admin, host is required",
            "postgresql, localhost, 0, shop, admin, port must be a number between 1 and 65535",
            "postgresql, localhost, 65536, shop, admin, port must be a number between 1 and 65535",
            "postgresql, localhost, abc, shop, admin, port must be a number between 1 and 65535",
            "postgresql, localhost, 5432, null, admin, dbName is required",
            "postgresql, localhost, 5432, shop, null, user is required"})
    void malformedRequest(String dbmsId, String host, String port, String dbName, String user, String detail) {
        PreviewRequest request = new PreviewRequest(dbmsId, host, port, dbName, user, null, "secret");

        assertEquals(detail, request.problem().orElseThrow());
    }

    @ParameterizedTest
    @CsvSource(nullValues = "null", value = {"null", "''"})
    void passwordIsRequired(String password) {
        PreviewRequest request = new PreviewRequest("postgresql", "localhost", "5432", "shop", "admin", null, password);

        assertEquals("password is required", request.problem().orElseThrow());
    }

    @Test
    void validRequestBuildsTheJdbcUrl() {
        PreviewRequest request = new PreviewRequest(
                "postgresql", " db.example.org ", "15432", "shop", "admin", "ssl=true", "secret");

        assertTrue(request.problem().isEmpty());
        assertEquals("jdbc:postgresql://db.example.org:15432/shop?ssl=true",
                request.connectionData().jdbcConnectionString());
    }

    @Test
    void passwordIsNeverRendered() {
        PreviewRequest request = new PreviewRequest(
                "postgresql", "localhost", "5432", "shop", "admin", null, "S3cret-preview!");

        assertFalse(request.toString().contains("S3cret-preview!"));
        assertFalse(request.connectionData().toString().contains("S3cret-preview!"));
    }
}
