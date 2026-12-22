package ch.admin.bar.siardsuite.localwebapp.log;

import ch.admin.bar.siardsuite.localwebapp.support.Sessions;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.QuarkusTestProfile;
import io.quarkus.test.junit.TestProfile;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

import static ch.admin.bar.siardsuite.localwebapp.support.Sessions.authenticated;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec requirement "Read the current log", and the session scenarios of the log file
 * requirements. The handler is off, so each test writes the file's content itself.
 */
@QuarkusTest
@TestProfile(LogResourceTest.OwnLogFileProfile.class)
class LogResourceTest {

    private static final String SECRET_FILE_LINE = "first line of another file";

    @ConfigProperty(name = "quarkus.log.file.path")
    String currentFile;

    private Path file;

    @BeforeEach
    void setUp() {
        file = Path.of(currentFile);
    }

    private void writeLines(int count) throws IOException {
        Files.write(file, IntStream.rangeClosed(1, count).mapToObj(n -> "line " + n).toList());
    }

    @Test
    void last100Lines() throws IOException {
        writeLines(250);

        List<String> lines = authenticated().get("/api/log")
                .then().statusCode(200)
                .body("fileName", is(file.getFileName().toString()))
                .body("path", is(file.toAbsolutePath().toString()))
                .body("truncated", is(true))
                .extract().jsonPath().getList("lines", String.class);
        assertEquals(IntStream.rangeClosed(151, 250).mapToObj(n -> "line " + n).toList(), lines);
    }

    @Test
    void shortFile() throws IOException {
        writeLines(12);

        authenticated().get("/api/log").then().statusCode(200)
                .body("lines.size()", is(12))
                .body("truncated", is(false));
    }

    @Test
    void exactly100LinesAreTheWholeFile() throws IOException {
        writeLines(100);

        authenticated().get("/api/log").then().statusCode(200)
                .body("lines.size()", is(100))
                .body("truncated", is(false));
    }

    @Test
    void oneLineMoreIsTruncated() throws IOException {
        writeLines(101);

        authenticated().get("/api/log").then().statusCode(200)
                .body("lines.size()", is(100))
                .body("lines[0]", is("line 2"))
                .body("truncated", is(true));
    }

    @Test
    void downloadTheWholeFile() throws IOException {
        writeLines(250);

        String body = authenticated().get("/api/log/file")
                .then().statusCode(200)
                .header("Content-Disposition", is("attachment; filename=\"" + file.getFileName() + "\""))
                .extract().asString();
        assertEquals(Files.readString(file), body);
    }

    @Test
    void fileDeletedMeanwhile() throws IOException {
        Files.deleteIfExists(file);

        authenticated().get("/api/log").then().statusCode(404).contentType("application/problem+json");
        authenticated().get("/api/log/file").then().statusCode(404).contentType("application/problem+json");
    }

    @Test
    void noOtherFileCanBeRead() throws IOException {
        writeLines(3);
        Path other = Files.writeString(file.resolveSibling("siard-suite.db"), SECRET_FILE_LINE);
        // encoded here, because encoding is off for the raw ..%2F segment; a Windows path has backslashes
        String otherPath = URLEncoder.encode(other.toString(), StandardCharsets.UTF_8);
        try {
            for (String path : new String[] {
                    "/api/log/file?path=" + otherPath, "/api/log/file/..%2F" + other.getFileName(),
                    "/api/log?path=" + otherPath}) {
                String body = authenticated().urlEncodingEnabled(false).get(path).then().extract().asString();
                assertFalse(body.contains(SECRET_FILE_LINE), path + " answered " + body);
            }
        } finally {
            Files.delete(other);
        }
    }

    @Test
    void readingRequiresASession() throws IOException {
        writeLines(3);

        for (String path : new String[] {"/api/log", "/api/log/file"}) {
            String body = given().get(path)
                    .then().statusCode(401).contentType("application/problem+json")
                    .extract().asString();
            assertFalse(body.contains("line 1"), path + " answered " + body);
            given().cookie(Sessions.cookieName(), "invalid").get(path).then().statusCode(401);
        }
    }

    @Test
    void cleanupIsNotReachableFromTheApi() throws IOException {
        writeLines(3);

        given().delete("/api/log").then().statusCode(401);
        given().post("/api/log").then().statusCode(401);

        assertTrue(Files.exists(file));
        authenticated().get("/api/log").then().statusCode(200).body("lines[0]", containsString("line 1"));
    }

    /** Its own file in its own folder, with the handler off, so the test controls the content. */
    public static class OwnLogFileProfile implements QuarkusTestProfile {

        @Override
        public Map<String, String> getConfigOverrides() {
            try {
                Path folder = Files.createTempDirectory("siard-log-resource");
                return Map.of(
                        "quarkus.log.file.enabled", "false",
                        "quarkus.log.file.path", folder.resolve("siard-suite-local-test.log").toString());
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
    }
}
