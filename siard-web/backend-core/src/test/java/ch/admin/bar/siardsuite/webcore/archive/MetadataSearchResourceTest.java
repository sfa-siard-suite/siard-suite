package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siardsuite.webcore.error.ProblemDetail;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.path.json.JsonPath;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.get;
import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.newScope;
import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.post;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec archive-metadata-search, requirements "Metadata search API", "Searched values", "Draft values are searched"
 * and "Hits in tree order" through {@code POST /api/archives/{archiveId}/metadata/search}.
 */
@QuarkusTest
class MetadataSearchResourceTest {

    @Inject
    ArchiveRegistry registry;

    private final ArchiveScope scope = newScope();

    @AfterEach
    void closeAll() {
        registry.closeAll();
    }

    @Test
    void searchFindsTableByItsName() throws IOException {
        String archive = open();
        String tsimple = TestArchives.tablePath("sample.siard", "TSIMPLE");

        JsonPath body = search(archive, request("tsimple", List.of(), 0)).then().statusCode(200)
                .extract().jsonPath();

        assertTrue(body.getLong("total") >= 1);
        assertEquals(0, body.getLong("offset"));
        Map<String, Object> hit = body.getMap("hits.find { it.path == '" + tsimple + "' }");
        assertEquals("table", hit.get("kind"));
        assertEquals("TSIMPLE", hit.get("name"));
        assertEquals(List.of("SampleSchema"), hit.get("parents"));
        assertTrue(((List<?>) hit.get("fields")).contains("name"));
    }

    @Test
    void malformedRequests() throws IOException {
        String archive = open();
        String tsimple = TestArchives.tablePath("sample.siard", "TSIMPLE");
        List<Map<String, Object>> requests = List.of(
                request(" ", List.of(), 0),
                request("tsimple", List.of(), -1),
                request("tsimple", List.of(change("/schemas/99/tables/0", "description", "x")), 0),
                request("tsimple", List.of(change(tsimple, "name", "x")), 0));
        for (Map<String, Object> request : requests) {
            search(archive, request).then().statusCode(400).contentType(startsWith(ProblemDetail.MEDIA_TYPE))
                    .body(not(containsString("hits")));
        }
    }

    @Test
    void unknownArchive() {
        search("/api/archives/no-such-archive", request("tsimple", List.of(), 0)).then().statusCode(404)
                .contentType(startsWith(ProblemDetail.MEDIA_TYPE));
    }

    @Test
    void searchWithoutSession() throws IOException {
        String archive = open();
        String tsimple = TestArchives.tablePath("sample.siard", "TSIMPLE");
        long recordsRead = registry.recordsRead();
        byte[] file = Files.readAllBytes(TestArchives.fixture("sample.siard"));

        // a plain search, a non-ASCII term, a draft and a later offset: all refused before anything is searched
        for (Map<String, Object> request : List.of(request("tsimple", List.of(), 0), request("änderung", List.of(), 0),
                request("tsimple", List.of(change(tsimple, "description", "x")), 2))) {
            given().contentType("application/json").body(request).post(archive + "/metadata/search")
                    .then().statusCode(401)
                    .body(not(containsString("SampleSchema")), not(containsString("TSIMPLE")),
                            not(containsString("hits")), not(containsString("total")));
        }
        assertEquals(recordsRead, registry.recordsRead());
        assertArrayEquals(file, Files.readAllBytes(TestArchives.fixture("sample.siard")), "archive file changed");
    }

    @Test
    void noMatch() throws IOException {
        String archive = open();

        JsonPath body = search(archive, request("zz-no-such-value-zz", List.of(), 0)).then().statusCode(200)
                .extract().jsonPath();

        assertEquals(0, body.getLong("total"));
        assertEquals(List.of(), body.getList("hits"));
    }

    @Test
    void draftIsSearchedAndNothingIsWrittenOrRead() throws IOException {
        String archive = open();
        String tsimple = TestArchives.tablePath("sample.siard", "TSIMPLE");
        String revision = get(scope, archive).then().statusCode(200).extract().path("revision");
        long recordsRead = registry.recordsRead();

        JsonPath body = search(archive, request("draftonly",
                List.of(change(tsimple, "description", "a draftonly text")), 0))
                .then().statusCode(200).extract().jsonPath();

        assertEquals(List.of("description"), body.getList("hits.find { it.path == '" + tsimple + "' }.fields"));
        assertEquals(revision, get(scope, archive).then().statusCode(200).extract().path("revision"));
        assertEquals(recordsRead, registry.recordsRead());
    }

    @Test
    void laterOffsetContinuesTheList() throws IOException {
        String archive = open();

        JsonPath first = search(archive, request("e", List.of(), 0)).then().statusCode(200).extract().jsonPath();
        JsonPath second = search(archive, request("e", List.of(), 2)).then().statusCode(200).extract().jsonPath();

        List<Object> paths = first.getList("hits.path");
        assertTrue(first.getLong("total") > 2, paths::toString);
        assertEquals(first.getLong("total"), second.getLong("total"));
        assertEquals(paths.subList(2, paths.size()), second.getList("hits.path"));
    }

    @Test
    void offsetBeyondTheEnd() throws IOException {
        String archive = open();

        long total = search(archive, request("tsimple", List.of(), 0)).then().statusCode(200)
                .extract().jsonPath().getLong("total");
        JsonPath body = search(archive, request("tsimple", List.of(), 100000)).then().statusCode(200)
                .extract().jsonPath();

        assertEquals(total, body.getLong("total"));
        assertEquals(List.of(), body.getList("hits"));
    }

    private String open() throws IOException {
        return "/api/archives/" + registry.register(scope, TestArchives.fixture("sample.siard"), () -> { }).value();
    }

    private io.restassured.response.Response search(String archive, Map<String, Object> request) {
        return post(scope, archive + "/metadata/search", request);
    }

    private static Map<String, Object> request(String q, List<Map<String, String>> changes, long offset) {
        Map<String, Object> request = new HashMap<>();
        request.put("q", q);
        request.put("changes", changes);
        request.put("offset", offset);
        return request;
    }

    private static Map<String, String> change(String path, String field, String value) {
        return Map.of("path", path, "field", field, "value", value);
    }
}
