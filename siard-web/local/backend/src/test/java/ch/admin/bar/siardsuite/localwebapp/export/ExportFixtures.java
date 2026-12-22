package ch.admin.bar.siardsuite.localwebapp.export;

import static ch.admin.bar.siardsuite.localwebapp.support.Sessions.authenticated;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.Enumeration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipOutputStream;

import io.restassured.response.Response;

/** Archives, requests and a row hold for the export tests. */
final class ExportFixtures {

    static final Duration WAIT = Duration.ofSeconds(20);

    private ExportFixtures() {
    }

    static Path copy(Path dir, String fixture, String name) throws IOException {
        return Files.copy(Path.of(System.getProperty("siard.testfiles"), fixture), dir.resolve(name));
    }

    /** sample.siard whose first LOB of TSIMPLE refers to a path leaving the table's LOB folder. */
    static Path evilSample(Path dir) throws IOException {
        Path siard = copy(dir, "sample.siard", "evil.siard");
        Path rewritten = dir.resolve("evil.tmp");
        try (ZipFile zip = new ZipFile(siard.toFile());
             OutputStream out = Files.newOutputStream(rewritten);
             ZipOutputStream zipOut = new ZipOutputStream(out)) {
            Enumeration<? extends ZipEntry> entries = zip.entries();
            while (entries.hasMoreElements()) {
                ZipEntry entry = entries.nextElement();
                zipOut.putNextEntry(new ZipEntry(entry.getName()));
                try (InputStream in = zip.getInputStream(entry)) {
                    if (entry.getName().equals("content/schema0/table0/table0.xml")) {
                        String xml = new String(in.readAllBytes(), StandardCharsets.UTF_8);
                        zipOut.write(xml.replaceFirst("file=\"[^\"]*\"",
                                "file=\"content/schema0/table0/../../../../evil.bin\"").getBytes(StandardCharsets.UTF_8));
                    } else {
                        in.transferTo(zipOut);
                    }
                }
                zipOut.closeEntry();
            }
        }
        return Files.move(rewritten, siard, StandardCopyOption.REPLACE_EXISTING);
    }

    static String open(Path file) {
        return authenticated().contentType("application/json").body(Map.of("path", file.toString()))
                .post("/api/archive-files").then().statusCode(201).extract().path("archiveId");
    }

    static Map<String, Object> request(String format, Object folder, List<Map<String, String>> tables) {
        java.util.HashMap<String, Object> body = new java.util.HashMap<>();
        body.put("format", format);
        body.put("folder", folder);
        body.put("tables", tables);
        return body;
    }

    static List<Map<String, String>> tsimple() {
        return List.of(Map.of("schema", "SampleSchema", "table", "TSIMPLE"));
    }

    static Response start(String archiveId, Path folder) {
        return authenticated().contentType("application/json").body(request("html", folder.toString(), tsimple()))
                .post(path(archiveId));
    }

    static String path(String archiveId) {
        return "/api/archive-files/" + archiveId + "/exports";
    }

    static List<String> names(Path folder) throws IOException {
        try (Stream<Path> entries = Files.list(folder)) {
            return entries.map(p -> p.getFileName().toString()).sorted().toList();
        }
    }

    /** Holds an export after its first row until released; {@link #awaitHeld} tells when it got there. */
    static final class RowHold implements Runnable {

        private final CountDownLatch held = new CountDownLatch(1);
        private final CountDownLatch release = new CountDownLatch(1);

        @Override
        public void run() {
            held.countDown();
            try {
                release.await(WAIT.toMillis(), TimeUnit.MILLISECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }

        void awaitHeld() throws InterruptedException {
            assertTrue(held.await(WAIT.toMillis(), TimeUnit.MILLISECONDS), "the export did not reach its first row");
        }

        void release() {
            release.countDown();
        }
    }

    /** Waits until the export has ended. */
    static ExportState awaitEnd(Export export) throws InterruptedException {
        assertTrue(export.awaitEnd(WAIT.toMillis()), "the export did not end");
        return export.state();
    }
}
