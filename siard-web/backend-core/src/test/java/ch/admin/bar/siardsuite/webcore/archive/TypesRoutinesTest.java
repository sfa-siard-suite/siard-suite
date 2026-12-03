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
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.nullValue;
import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec requirement "Type and routine details".
 */
@QuarkusTest
class TypesRoutinesTest {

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
    void attributesOfAType() throws IOException {
        String archive = open("sfdboe.siard");

        get(scope, archive + "/schemas/1/types/0").then()
                .statusCode(200)
                .contentType(startsWith("application/json"))
                .body("name", equalTo("CUST_ADDRESS_TYP"))
                .body("attributes.name",
                        contains("STREET_ADDRESS", "POSTAL_CODE", "CITY", "STATE_PROVINCE", "COUNTRY_ID"))
                .body("attributes.position", contains(1, 2, 3, 4, 5))
                .body("attributes[2].type", equalTo("VARCHAR(30)"))
                .body("attributes[2].nullable", equalTo(true))
                .body("attributes[2].cardinality", nullValue());
    }

    @Test
    void attributeOfAUserDefinedType() throws IOException {
        String archive = open("sample.siard");

        get(scope, archive + "/schemas/0/types/2").then()
                .statusCode(200)
                .body("name", equalTo("TUDTC"))
                .body("attributes[1].name", equalTo("NESTEDROW"))
                .body("attributes[1].type", nullValue())
                .body("attributes[1].typeSchema", equalTo("SampleSchema"))
                .body("attributes[1].typeName", equalTo("TUDTS"));
    }

    @Test
    void routineWithSourceAndParameters() throws IOException {
        String archive = open("sample-datalink-2-2.siard");

        String source = get(scope, archive + "/schemas/0/routines/1").then()
                .statusCode(200)
                .body("name", equalTo("compare"))
                .body("returnType", equalTo("INTEGER"))
                .body("body", nullValue())
                .body("parameters.name", contains("s1", "s2"))
                .body("parameters.position", contains(1, 2))
                .body("parameters.mode", everyItem(equalTo("IN")))
                .body("parameters.type", everyItem(equalTo("VARCHAR(256)")))
                .extract().path("source");

        assertTrue(source.startsWith("int iCompare = 0;"), source);
        assertEquals(6, source.lines().count());
    }

    @Test
    void unescapedLineBreaksAreReadAsSpaces() throws IOException {
        String archive = open("sample.siard");

        String source = get(scope, archive + "/schemas/0/routines/1").then()
                .statusCode(200)
                .extract().path("source");

        assertTrue(source.startsWith("int iCompare = 0; if (s1 < s2)"), source);
        assertEquals(1, source.lines().count());
    }

    @Test
    void indexOutOfRange() throws IOException {
        String archive = open("sample.siard");

        for (String path : List.of("/schemas/0/types/3", "/schemas/0/routines/2", "/schemas/0/types/-1",
                "/schemas/7/routines/0")) {
            get(scope, archive + path).then()
                    .statusCode(404)
                    .contentType(startsWith(ProblemDetail.MEDIA_TYPE));
        }
    }
}
