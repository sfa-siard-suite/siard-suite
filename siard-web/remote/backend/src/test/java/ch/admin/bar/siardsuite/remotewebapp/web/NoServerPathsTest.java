package ch.admin.bar.siardsuite.remotewebapp.web;

import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.Response;
import org.junit.jupiter.api.Test;

import java.util.List;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertFalse;

/** Spec requirement "No server paths exposed": responses. The startup log is checked in NoPathsInLogIT. */
@QuarkusTest
class NoServerPathsTest {

    private static final List<String> SERVER_PATHS = List.of(
            System.getProperty("user.dir"), System.getProperty("java.io.tmpdir"), System.getProperty("user.home"));

    @Test
    void errorResponsesContainNoPath() {
        assertNoPath(given().get("/api/does-not-exist"));
        assertNoPath(given().get("/api/archives/unknown-id"));
        assertNoPath(given().get("/no-such-asset.js"));
    }

    @Test
    void refusedRequestsContainNoPath() {
        Response unauthorized = given().get("/api/archives/any-id");
        Response forbidden = given().header("Sec-Fetch-Site", "same-site").get("/api/archives/any-id");
        unauthorized.then().statusCode(401).body("$", not(hasKey("detail")));
        forbidden.then().statusCode(403).body("$", not(hasKey("detail")));
        assertNoPath(unauthorized);
        assertNoPath(forbidden);
    }

    private static void assertNoPath(Response response) {
        String body = response.asString();
        for (String path : SERVER_PATHS) {
            assertFalse(body.contains(path), "response body contains " + path + ": " + body);
        }
    }
}
