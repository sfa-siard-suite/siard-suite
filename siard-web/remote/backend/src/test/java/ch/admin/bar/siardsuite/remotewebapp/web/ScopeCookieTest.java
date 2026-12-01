package ch.admin.bar.siardsuite.remotewebapp.web;

import ch.admin.bar.siardsuite.remotewebapp.support.Scopes;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveId;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.Response;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.io.IOException;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.stream.Stream;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec requirement "Anonymous session scope" (design D1). */
@QuarkusTest
class ScopeCookieTest {

    @Inject
    ArchiveRegistry registry;

    @AfterEach
    void closeAll() {
        registry.closeAll();
    }

    @Test
    void firstRequestGetsAScopeCookie() {
        Response response = given().get("/");
        response.then().statusCode(200);

        List<String> cookies = Scopes.scopeCookies(response);
        assertEquals(1, cookies.size(), cookies.toString());
        String[] parts = cookies.get(0).split(";\\s*");
        // attribute names are case-insensitive (RFC 6265); Vert.x writes "HTTPOnly"
        List<String> attributes = Stream.of(parts).skip(1).map(a -> a.toLowerCase(Locale.ROOT)).toList();
        assertTrue(attributes.contains("secure"), attributes.toString());
        assertTrue(attributes.contains("httponly"), attributes.toString());
        assertTrue(attributes.contains("samesite=lax"), attributes.toString());
        assertTrue(attributes.contains("path=/"), attributes.toString());
        assertFalse(attributes.stream()
                .anyMatch(a -> a.startsWith("max-age") || a.startsWith("expires") || a.startsWith("domain")),
                attributes.toString());

        String value = parts[0].substring(ScopeCookie.NAME.length() + 1);
        assertEquals(16, Base64.getUrlDecoder().decode(value).length);
    }

    @Test
    void existingCookieIsKept() {
        Response response = given().cookie(ScopeCookie.NAME, Scopes.newScope()).get("/");

        response.then().statusCode(200);
        assertEquals(List.of(), Scopes.scopeCookies(response));
    }

    @Test
    void healthProbesGetNoScopeCookie() {
        Response response = given().get("/q/health/live");

        response.then().statusCode(200);
        assertEquals(List.of(), Scopes.scopeCookies(response));
    }

    @Test
    void twoBrowserSessionsGetDifferentScopes() {
        assertNotEquals(Scopes.newScope(), Scopes.newScope());
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "abc", "AAAAAAAAAAAAAAAAAAAAA", "AAAAAAAAAAAAAAAAAAAAA+", "AAAAAAAAAAAAAAAAAAAAA.",
            "AAAAAAAAAAAAAAAAAAAAAA=="})
    void malformedCookieIsReplaced(String malformed) {
        Response response = given().cookie(ScopeCookie.NAME, malformed).get("/");

        List<String> cookies = Scopes.scopeCookies(response);
        assertEquals(1, cookies.size(), cookies.toString());
        String value = cookies.get(0).substring(ScopeCookie.NAME.length() + 1).split(";", 2)[0];
        assertTrue(ScopeCookie.isWellFormed(value), value);
    }

    @Test
    void archiveApiWithoutAScopeCookie() {
        given().get("/api/archives/any-id")
                .then().statusCode(401).contentType(startsWith("application/problem+json"));
        given().cookie(ScopeCookie.NAME, "short").get("/api/archives/any-id")
                .then().statusCode(401).contentType(startsWith("application/problem+json"));
    }

    @Test
    void anotherSessionCannotReachAnArchive() throws IOException {
        String sessionA = Scopes.newScope();
        ArchiveId id = Scopes.registerSample(registry, sessionA);

        given().cookie(ScopeCookie.NAME, Scopes.newScope()).get("/api/archives/" + id.value())
                .then().statusCode(404).contentType(startsWith("application/problem+json"));
        given().cookie(ScopeCookie.NAME, sessionA).get("/api/archives/" + id.value())
                .then().statusCode(200);
    }
}
