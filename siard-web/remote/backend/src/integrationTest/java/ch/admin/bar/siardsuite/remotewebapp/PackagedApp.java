package ch.admin.bar.siardsuite.remotewebapp;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.OptionalInt;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Runs the packaged app ({@code build/quarkus-app/quarkus-run.jar}) as a separate process in the
 * production profile, on a free port. Use it in try-with-resources.
 */
final class PackagedApp implements AutoCloseable {

    static final Duration STARTUP_TIMEOUT = Duration.ofSeconds(30);

    private static final HttpClient HTTP = HttpClient.newBuilder()
            .proxy(HttpClient.Builder.NO_PROXY)
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();
    private static final Path RUN_JAR = Path.of("build/quarkus-app/quarkus-run.jar");
    private static final Pattern LISTENING = Pattern.compile("Listening on: http://0\\.0\\.0\\.0:(\\d+)");

    private final Process process;
    private final List<String> output = new CopyOnWriteArrayList<>();
    private final Thread shutdownHook;
    private int port;

    private PackagedApp(Process process) {
        this.process = process;
        this.shutdownHook = new Thread(process::destroyForcibly);
        Runtime.getRuntime().addShutdownHook(shutdownHook);
        Thread reader = new Thread(this::readOutput, "packaged-app-output");
        reader.setDaemon(true);
        reader.start();
    }

    /** Starts the app with these environment variables added; does not wait for it. */
    static PackagedApp launch(Map<String, String> environment) throws IOException {
        if (!Files.isRegularFile(RUN_JAR)) {
            throw new IllegalStateException("quarkus-run.jar missing; run quarkusBuild first");
        }
        List<String> command = new ArrayList<>();
        command.add(ProcessHandle.current().info().command().orElse("java"));
        // siard-api's JVM flags, passed by the quarkusIntTest task from siard-web/build.gradle.kts
        command.addAll(List.of(System.getProperty("siard.api-jvm-args").split("\n")));
        command.add("-Djava.io.tmpdir=" + System.getProperty("java.io.tmpdir"));
        command.add("-Dquarkus.http.port=0");
        command.add("-jar");
        command.add(RUN_JAR.toString());
        ProcessBuilder builder = new ProcessBuilder(command).redirectErrorStream(true);
        builder.environment().putAll(environment);
        return new PackagedApp(builder.start());
    }

    /** Starts the app and waits until it listens. */
    static PackagedApp start() throws IOException, InterruptedException {
        PackagedApp app = launch(Map.of());
        try {
            app.awaitListening();
            return app;
        } catch (RuntimeException | InterruptedException e) {
            app.close();
            throw e;
        }
    }

    /** The app's output so far (stdout and stderr). */
    List<String> output() {
        return List.copyOf(output);
    }

    HttpResponse<String> get(String path) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .timeout(Duration.ofSeconds(10)).GET().build();
        return HTTP.send(request, HttpResponse.BodyHandlers.ofString());
    }

    /** Waits for the process to end on its own; its exit code, or empty after the timeout. */
    OptionalInt awaitExit(Duration timeout) throws InterruptedException {
        return process.waitFor(timeout.toMillis(), TimeUnit.MILLISECONDS)
                ? OptionalInt.of(process.exitValue())
                : OptionalInt.empty();
    }

    @Override
    public void close() {
        process.destroy();
        try {
            if (!process.waitFor(10, TimeUnit.SECONDS)) {
                process.destroyForcibly().waitFor(10, TimeUnit.SECONDS);
            }
        } catch (InterruptedException e) {
            process.destroyForcibly();
            Thread.currentThread().interrupt();
        } finally {
            try {
                Runtime.getRuntime().removeShutdownHook(shutdownHook);
            } catch (IllegalStateException alreadyShuttingDown) {
                // the hook runs anyway
            }
        }
    }

    private void awaitListening() throws InterruptedException {
        Instant deadline = Instant.now().plus(STARTUP_TIMEOUT);
        while (Instant.now().isBefore(deadline)) {
            for (String line : output) {
                Matcher matcher = LISTENING.matcher(line);
                if (matcher.find()) {
                    port = Integer.parseInt(matcher.group(1));
                    return;
                }
            }
            if (!process.isAlive()) {
                throw new IllegalStateException("app exited before listening:\n" + String.join("\n", output));
            }
            Thread.sleep(100);
        }
        throw new IllegalStateException("app not listening within " + STARTUP_TIMEOUT + ":\n" + String.join("\n", output));
    }

    private void readOutput() {
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                output.add(line);
            }
        } catch (IOException ignored) {
            // the process ended
        }
    }
}
