package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaColumn;
import ch.admin.bar.siard2.api.facade.MetaTableFacade;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siardsuite.webcore.error.ProblemDetail;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.Response;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.fixture;
import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.get;
import static ch.admin.bar.siardsuite.webcore.archive.TestArchives.newScope;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * Spec requirements "Archive metadata" and "Schema, table and view structure", on {@code sample.siard}.
 */
@QuarkusTest
class StructureTest {

    @Inject
    ArchiveRegistry registry;

    @TempDir
    Path tmp;

    @AfterEach
    void closeAll() {
        registry.closeAll();
    }

    private ArchiveScope scope;

    private String open(Path file) throws IOException {
        scope = newScope();
        return "/api/archives/" + registry.register(scope, file, () -> { }).value();
    }

    @Test
    void metadataOfTheSampleArchive() throws IOException {
        String archive = open(fixture("sample.siard"));

        get(scope, archive).then()
                .statusCode(200)
                .contentType(startsWith("application/json"))
                .body("dbName", equalTo("Sample Database"))
                .body("archiver", equalTo("Hartwig Thomas"))
                .body("archivalDate", equalTo("2018-02-01"))
                .body("databaseProduct", equalTo("Fictitious SIARD database"))
                .body("connection", equalTo("jdbc:siard:sample"))
                .body("databaseUser", equalTo("SampleUser"))
                .body("userCount", equalTo(2))
                .body("roleCount", equalTo(0))
                .body("privilegeCount", equalTo(1))
                .body("schemas", hasSize(1))
                .body("schemas[0].index", equalTo(0))
                .body("schemas[0].name", equalTo("SampleSchema"));
    }

    @Test
    void fieldMissingInTheArchiveIsNull() throws IOException {
        String archive = open(fixture("sample.siard"));

        get(scope, archive).then()
                .statusCode(200)
                .body("$", hasKey("lobFolder"))
                .body("lobFolder", nullValue());
    }

    @Test
    void unknownArchiveId() {
        get(newScope(), "/api/archives/" + ArchiveId.random().value()).then()
                .statusCode(404)
                .contentType(startsWith(ProblemDetail.MEDIA_TYPE));
    }

    @Test
    void writeMethodsAreRejected() throws IOException {
        Path file = fixture("sample.siard");
        long size = Files.size(file);
        FileTime mtime = Files.getLastModifiedTime(file);
        String archive = open(file);

        for (String method : List.of("PUT", "POST")) {
            given().header(TestScopeResolver.HEADER, scope.value()).contentType("application/json").body("{}")
                    .request(method, archive)
                    .then()
                    .statusCode(405)
                    .contentType(startsWith(ProblemDetail.MEDIA_TYPE));
        }
        assertEquals(size, Files.size(file));
        assertEquals(mtime, Files.getLastModifiedTime(file));
    }

    @Test
    void tablesOfASchema() throws IOException {
        String archive = open(fixture("sample.siard"));

        get(scope, archive + "/schemas/0").then()
                .statusCode(200)
                .body("tables.name", contains("TSIMPLE", "TCOMPLEX"))
                .body("tables.rows", contains(4, 2))
                .body("tables.columnCount", contains(25, 5))
                .body("views.name", contains("VIEW1", "VIEW2"))
                .body("views.columnCount", contains(3, 2))
                .body("views.rows", contains(0, 0));
    }

    @Test
    void typesAndRoutinesOfASchema() throws IOException {
        String archive = open(fixture("sample.siard"));

        get(scope, archive + "/schemas/0").then()
                .statusCode(200)
                .body("types.name", contains("TDISTINCT", "TUDTS", "TUDTC"))
                .body("types.category", contains("distinct", "udt", "udt"))
                .body("types.base", contains("INTEGER", null, null))
                .body("types.attributeCount", contains(0, 3, 2))
                .body("types.instantiable", everyItem(equalTo(true)))
                .body("types.final", everyItem(equalTo(true)))
                .body("routines.name", contains("digest", "compare"))
                .body("routines.specificName", contains("digest", "compare"))
                .body("routines.parameterCount", contains(1, 2))
                .body("routines.returnType", contains(null, "INTEGER"));
    }

    @Test
    void schemaWithoutTypesAndRoutines() throws IOException {
        String archive = open(fixture("sfdboe.siard"));

        get(scope, archive + "/schemas/0").then()
                .statusCode(200)
                .body("name", equalTo("HR"))
                .body("types", empty())
                .body("routines", empty());
    }

    @Test
    void columnsOfATable() throws IOException {
        List<String> expected = new ArrayList<>();
        Archive reference = ArchiveImpl.newInstance();
        reference.openReadOnly(fixture("sample.siard").toFile());
        try {
            for (MetaColumn column : new MetaTableFacade(reference.getSchema(0).getTable(0).getMetaTable()).getMetaColums()) {
                expected.add(column.getName());
            }
        } finally {
            reference.close();
        }
        String archive = open(fixture("sample.siard"));

        Response response = get(scope, archive + "/schemas/0/tables/0");
        response.then().statusCode(200).body("rows", equalTo(4));
        assertEquals(expected, response.jsonPath().getList("columns.name"));
        for (Map<String, Object> column : response.jsonPath().<Map<String, Object>>getList("columns")) {
            assertFalse(((String) column.get("type")).isEmpty(), column.toString());
            assertInstanceOf(Boolean.class, column.get("nullable"), column.toString());
        }
    }

    @Test
    void metadataOfAView() throws IOException {
        String archive = open(fixture("sample.siard"));

        get(scope, archive + "/schemas/0/views/1").then()
                .statusCode(200)
                .body("name", equalTo("VIEW2"))
                .body("queryOriginal", equalTo("SELECT COL1, COL2 FROM SOMETABLE"))
                .body("query", nullValue())
                .body("rows", equalTo(0))
                .body("description", equalTo("Projection of SOMETABLE"))
                .body("columns.name", contains("ID", "NAME"))
                .body("columns.position", contains(1, 2))
                .body("columns.type", contains("INTEGER", "VARCHAR(256)"))
                .body("columns.cardinality", contains(nullValue(), nullValue()));
    }

    @Test
    void fieldsOfAColumn() throws IOException {
        String archive = open(fixture("sample.siard"));

        Response tsimple = get(scope, archive + "/schemas/0/tables/0");
        tsimple.then().statusCode(200);
        Map<String, Object> cinteger = column(tsimple, "CINTEGER");
        assertEquals(14, cinteger.get("position"));
        assertEquals("INTEGER", cinteger.get("type"));
        assertEquals(false, cinteger.get("nullable"));
        assertNull(cinteger.get("cardinality"));
        assertEquals(Set.of("position", "name", "type", "typeSchema", "typeName", "typeOriginal",
                "nullable", "defaultValue", "cardinality", "lobFolder", "mimeType", "description", "lob"),
                cinteger.keySet());

        Response tcomplex = get(scope, archive + "/schemas/0/tables/1");
        tcomplex.then().statusCode(200);
        Map<String, Object> carray = column(tcomplex, "CARRAY");
        assertEquals(4, carray.get("position"));
        assertEquals("VARCHAR(256)", carray.get("type"));
        assertEquals(4, carray.get("cardinality"));
    }

    @Test
    void lobFolderOfAColumn() throws IOException {
        String archive = open(fixture("sql2008_2_1.siard"));

        Response table = get(scope, archive + "/schemas/0/tables/0");
        table.then().statusCode(200).body("name", equalTo("TESTSIMPLETABLE"));
        for (Map<String, Object> column : table.jsonPath().<Map<String, Object>>getList("columns")) {
            Object expected = "CCLOB".equals(column.get("name")) ? "../lobs/" : null;
            assertEquals(expected, column.get("lobFolder"), column.toString());
        }
    }

    private static Map<String, Object> column(Response table, String name) {
        return table.jsonPath().<Map<String, Object>>getList("columns").stream()
                .filter(column -> name.equals(column.get("name")))
                .findFirst()
                .orElseThrow();
    }

    /**
     * The end of {@code VIEW2} in {@code sample.siard}'s metadata, with its line breaks and tabs. Searching for
     * {@code <rows>0</rows>} alone would also remove {@code VIEW1}'s count; together with {@code </views>} it only
     * matches {@code VIEW2}, the last view.
     */
    private static final String VIEW2_END = "<rows>0</rows>\n\t\t\t\t</view>\n\t\t\t</views>";
    private static final String VIEW2_END_WITHOUT_ROWS = "</view>\n\t\t\t</views>";

    @Test
    void viewWithoutARowCount() throws IOException {
        Path crafted = CraftedArchive.of("sample.siard")
                .replaceText(CraftedArchive.METADATA, VIEW2_END, VIEW2_END_WITHOUT_ROWS)
                .writeTo(tmp);
        String archive = open(crafted);

        get(scope, archive + "/schemas/0").then()
                .statusCode(200)
                .body("views.rows", contains(equalTo(0), nullValue()));
        get(scope, archive + "/schemas/0/views/1").then()
                .statusCode(200)
                .body("rows", nullValue());
    }

    @Test
    void indexOutOfRange() throws IOException {
        String archive = open(fixture("sample.siard"));

        for (String path : List.of("/schemas/7", "/schemas/0/tables/99", "/schemas/0/views/9", "/schemas/-1")) {
            get(scope, archive + path).then()
                    .statusCode(404)
                    .contentType(startsWith(ProblemDetail.MEDIA_TYPE));
        }
    }

    @Test
    void namesAreDataNeverPaths() throws IOException {
        String schemaName = "../x/y\\z";
        String tableName = "../TSIMPLE";
        Path crafted = CraftedArchive.of("sample.siard")
                .replaceText(CraftedArchive.METADATA, "<name>SampleSchema</name>", "<name>" + schemaName + "</name>")
                .replaceText(CraftedArchive.METADATA, "<name>TSIMPLE</name>", "<name>" + tableName + "</name>")
                .writeTo(tmp);
        String archive = open(crafted);

        get(scope, archive + "/schemas/0").then()
                .statusCode(200)
                .body("name", equalTo(schemaName))
                .body("tables[0].name", equalTo(tableName));
        get(scope, archive + "/schemas/0/tables/0").then()
                .statusCode(200)
                .body("name", equalTo(tableName));
    }
}
