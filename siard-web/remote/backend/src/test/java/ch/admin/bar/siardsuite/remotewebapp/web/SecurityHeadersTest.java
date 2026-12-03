package ch.admin.bar.siardsuite.remotewebapp.web;

import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.ValidatableResponse;
import org.junit.jupiter.api.Test;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;

/** Spec requirement "Security headers" (design D3). */
@QuarkusTest
class SecurityHeadersTest {

    @Test
    void startPageCarriesTheHeaders() {
        assertHeaders(given().get("/").then().statusCode(200));
    }

    @Test
    void errorResponseCarriesTheHeaders() {
        assertHeaders(given().get("/api/does-not-exist").then().statusCode(404));
    }

    @Test
    void refusedRequestsCarryTheHeaders() {
        assertHeaders(given().get("/api/archives/any-id").then().statusCode(401));
        assertHeaders(given().header("Sec-Fetch-Site", "cross-site").get("/api/archives/any-id").then().statusCode(403));
    }

    private static void assertHeaders(ValidatableResponse response) {
        response.header("Content-Security-Policy", allOf(
                        containsString("default-src 'self'"),
                        containsString("script-src 'self'"),
                        containsString("frame-ancestors 'none'"),
                        containsString("base-uri 'none'"),
                        containsString("form-action 'self'")))
                .header("X-Content-Type-Options", "nosniff")
                .header("Referrer-Policy", "no-referrer")
                .header("Strict-Transport-Security", "max-age=31536000");
    }
}
