package ch.admin.bar.siardsuite.localwebapp.log;

import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.StreamingOutput;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponses;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.util.ArrayDeque;
import java.util.List;

/**
 * The current run's log file (add-local-web-log-file design D4). The path comes from the
 * configuration, never from the request, so no other file can be read. Session checks apply
 * through the agent's request filters.
 */
@Path("/api/log")
public class LogResource {

    static final int LINES = 100;
    static final String MISSING = "The log file does not exist";

    @ConfigProperty(name = "quarkus.log.file.path")
    String currentFile;

    @GET
    @Produces(MediaType.APPLICATION_JSON)
    @Operation(summary = "The current run's log file and its last 100 lines")
    @APIResponses({
            @APIResponse(responseCode = "200", description = "OK"),
            @APIResponse(responseCode = "404", description = "The log file does not exist")})
    public LogTail tail() {
        java.nio.file.Path file = file();
        ArrayDeque<String> lines = new ArrayDeque<>();
        boolean truncated = false;
        // InputStreamReader replaces malformed bytes instead of failing
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(Files.newInputStream(file), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (lines.size() == LINES) {
                    lines.removeFirst();
                    truncated = true;
                }
                lines.addLast(line);
            }
        } catch (NoSuchFileException e) {
            throw new ProblemException(404, MISSING);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return new LogTail(file.getFileName().toString(), file.toString(), List.copyOf(lines), truncated);
    }

    @GET
    @Path("/file")
    @Produces(MediaType.TEXT_PLAIN)
    @Operation(summary = "The whole current log file as a download")
    @APIResponses({
            @APIResponse(responseCode = "200", description = "OK"),
            @APIResponse(responseCode = "404", description = "The log file does not exist")})
    public Response download() {
        java.nio.file.Path file = file();
        StreamingOutput content = output -> Files.copy(file, output);
        return Response.ok(content, MediaType.TEXT_PLAIN_TYPE.withCharset("UTF-8"))
                .header("Content-Disposition", "attachment; filename=\"" + file.getFileName() + "\"")
                .build();
    }

    private java.nio.file.Path file() {
        java.nio.file.Path file = java.nio.file.Path.of(currentFile).toAbsolutePath();
        if (!Files.isRegularFile(file)) {
            throw new ProblemException(404, MISSING);
        }
        return file;
    }

    @Schema(description = "The end of the current run's log file")
    public record LogTail(
            @Schema(required = true, description = "Name of the log file") String fileName,
            @Schema(required = true, description = "Absolute path of the log file") String path,
            @Schema(required = true, description = "The last 100 lines, oldest first") List<String> lines,
            @Schema(required = true, description = "True if the file has more lines than those returned")
            boolean truncated) {
    }
}
