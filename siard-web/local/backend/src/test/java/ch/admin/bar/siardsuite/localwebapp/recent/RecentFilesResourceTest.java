package ch.admin.bar.siardsuite.localwebapp.recent;

import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import ch.admin.bar.siardsuite.localwebapp.support.TempConnectionStoreProfile;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;
import jakarta.inject.Inject;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static ch.admin.bar.siardsuite.localwebapp.support.Sessions.authenticated;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

/** Spec requirements "List recent files" and "Remove a recent file". */
@QuarkusTest
@TestProfile(TempConnectionStoreProfile.class)
class RecentFilesResourceTest {

    @Inject
    RecentFileStore store;

    @TempDir
    Path dir;

    // the store is shared by all tests of this class; empty it before each one
    @BeforeEach
    void resetStore() {
        store.list().forEach(file -> store.delete(file.id()));
    }

    @Test
    void emptyList() {
        authenticated().get("/api/recent-files").then().statusCode(200).body("$", empty());
    }

    @Test
    void entriesAreNewestFirst() {
        Path one = dir.resolve("a").resolve("one.siard");
        Path two = dir.resolve("b").resolve("two.siard");
        store.record(one);
        store.record(two);

        authenticated().get("/api/recent-files")
                .then()
                .statusCode(200)
                .body("size()", is(2))
                .body("[0].fileName", is("two.siard"))
                .body("[0].folder", is(dir.resolve("b").toString()))
                .body("[0].path", is(two.toString()))
                .body("[0].id", notNullValue())
                .body("[0].openedAt", notNullValue())
                .body("[1].fileName", is("one.siard"));
    }

    @Test
    void listNeedsASession() {
        // a stored entry, so the 401 body is checked for a path that could leak
        store.record(dir.resolve("persisted.siard"));

        assertUnauthorized(given().get("/api/recent-files"), "persisted.siard");
        assertUnauthorized(given().cookie(Sessions.cookieName(), "invalid").get("/api/recent-files"), "persisted.siard");
    }

    @Test
    void removeKeepsTheFile() throws IOException {
        Path file = Files.writeString(dir.resolve("customers.siard"), "content");
        store.record(file);
        long id = store.list().get(0).id();

        authenticated().delete("/api/recent-files/" + id).then().statusCode(204);

        authenticated().get("/api/recent-files").then().statusCode(200).body("$", empty());
        assertEquals("content", Files.readString(file), "the file is unchanged");
    }

    @Test
    void unknownIdIs404() {
        authenticated().delete("/api/recent-files/424242")
                .then().statusCode(404).contentType("application/problem+json");
        authenticated().delete("/api/recent-files/not-a-number")
                .then().statusCode(404).contentType("application/problem+json");
    }

    @Test
    void removeNeedsASession() {
        store.record(dir.resolve("customers.siard"));
        long id = store.list().get(0).id();

        assertUnauthorized(given().delete("/api/recent-files/" + id), "customers.siard");
        assertUnauthorized(given().cookie(Sessions.cookieName(), "invalid").delete("/api/recent-files/" + id),
                "customers.siard");

        authenticated().get("/api/recent-files").then().statusCode(200).body("size()", is(1));
    }

    /** 401 problem details that do not name the recorded file. */
    private static void assertUnauthorized(io.restassured.response.Response response, String recordedFileName) {
        String body = response.then()
                .statusCode(401)
                .contentType("application/problem+json")
                .extract().asString();
        // the file name, not the path: JSON escapes Windows backslashes, so a leaked path would not match
        assertFalse(body.contains(recordedFileName), "no recorded file in the body: " + body);
    }
}
