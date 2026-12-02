package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siardsuite.webcore.error.ProblemDetail;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.List;

import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.fixture;
import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.get;
import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.newScope;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.hamcrest.Matchers.startsWith;

/**
 * Spec requirement "Users, roles and privileges".
 */
@QuarkusTest
class AccessListsTest {

    @Inject
    ArchiveRegistry registry;

    private ArchiveScope scope;

    @AfterEach
    void closeAll() {
        registry.closeAll();
    }

    private String open(String fixture) throws IOException {
        scope = newScope();
        return "/api/archives/" + registry.register(scope, fixture(fixture), () -> { }).value();
    }

    @Test
    void usersOfTheSampleArchive() throws IOException {
        String archive = open("sample.siard");

        get(scope, archive + "/users").then()
                .statusCode(200)
                .contentType(startsWith("application/json"))
                .body("$", hasSize(2))
                .body("name", contains("User1", "User2"))
                .body("[0].description", equalTo("First database user"))
                .body("[1].description", nullValue());
    }

    @Test
    void rolesAndPrivilegesOfAnOracleArchive() throws IOException {
        String archive = open("sfdboe.siard");

        get(scope, archive + "/roles").then()
                .statusCode(200)
                .body("name", contains("PM", "BI"))
                .body("admin", everyItem(equalTo("OE")));
        get(scope, archive + "/privileges").then()
                .statusCode(200)
                .body("$", hasSize(25))
                .body("[0].type", equalTo("REFERENCES"))
                .body("[0].object", equalTo("HR.COUNTRIES"))
                .body("[0].grantor", equalTo("HR"))
                .body("[0].grantee", equalTo("OE"))
                .body("[0].option", nullValue());
    }

    @Test
    void emptyListAndEmptyValue() throws IOException {
        String sample = open("sample.siard");
        get(scope, sample + "/roles").then()
                .statusCode(200)
                .body("$", empty());
        String sql1999 = open("sql1999.siard");
        get(scope, sql1999 + "/roles").then()
                .statusCode(200)
                .body("name", contains("public"))
                .body("[0].admin", equalTo(""));
    }

    @Test
    void unknownArchiveId() {
        ArchiveScope caller = newScope();
        for (String list : List.of("users", "roles", "privileges")) {
            get(caller, "/api/archives/" + ArchiveId.random().value() + "/" + list).then()
                    .statusCode(404)
                    .contentType(startsWith(ProblemDetail.MEDIA_TYPE));
        }
    }
}
