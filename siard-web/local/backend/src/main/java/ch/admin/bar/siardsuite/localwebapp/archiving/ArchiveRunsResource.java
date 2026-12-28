package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siardsuite.webcore.error.ProblemDetail;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponses;

/**
 * Archiving a previewed database to a SIARD file (spec local-web-archive-run, design D1): start, read, cancel, mark
 * as seen. Session, Host and {@code Sec-Fetch-Site} checks apply through the agent's request filters.
 */
@Path("/api/archive-runs")
public class ArchiveRunsResource {

    @Inject
    ArchiveRuns runs;

    @POST
    @Consumes(MediaType.APPLICATION_JSON)
    @Produces(MediaType.APPLICATION_JSON)
    @Operation(summary = "Archive a previewed database, or only its metadata, to a file")
    @APIResponses({
            @APIResponse(responseCode = "202", description = "Started",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON,
                            schema = @Schema(implementation = ArchiveRunStarted.class))),
            @APIResponse(responseCode = "400", description = "Malformed request, relative path or a folder",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class))),
            @APIResponse(responseCode = "404", description = "The preview is unknown or not ready",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class))),
            @APIResponse(responseCode = "409", description = "Type urn:siard-suite:archive-run-running: a database is "
                    + "being archived; type urn:siard-suite:target-open: the target is open in SIARD Suite; type "
                    + "urn:siard-suite:lob-folder-exists: the folder for large objects exists",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class))),
            @APIResponse(responseCode = "422", description = "Type urn:siard-suite:target-not-writable: the target's "
                    + "folder is missing or not writable; type urn:siard-suite:lob-folder-not-writable: the "
                    + "chosen parent folder for large objects is missing or not writable, or this archive's folder, for "
                    + "example mydb_lobs, cannot be created because a file with the same name exists",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class))),
            @APIResponse(responseCode = "503", description = "The preview's archive is busy",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))})
    public Response start(ArchiveRunRequest request) {
        ArchiveRun run = runs.start(request);
        return Response.accepted(new ArchiveRunStarted(run.id())).type(MediaType.APPLICATION_JSON).build();
    }

    @GET
    @Path("/{runId}")
    @Produces(MediaType.APPLICATION_JSON)
    @Operation(summary = "The run's state, request and result; an ended run stays readable until the next one starts")
    @APIResponses({
            @APIResponse(responseCode = "200", content = @Content(mediaType = MediaType.APPLICATION_JSON,
                    schema = @Schema(implementation = ArchiveRunDto.class))),
            @APIResponse(responseCode = "404", description = "Not Found")})
    public ArchiveRunDto get(@PathParam("runId") String runId) {
        return find(runId).toDto();
    }

    @DELETE
    @Path("/{runId}")
    @Operation(summary = "Cancel a running run; it deletes what it wrote. An ended run is left as it is")
    @APIResponses({
            @APIResponse(responseCode = "204", description = "No Content"),
            @APIResponse(responseCode = "404", description = "Not Found")})
    public Response cancel(@PathParam("runId") String runId) {
        runs.cancel(find(runId));
        return Response.noContent().build();
    }

    @PUT
    @Path("/{runId}/seen")
    @Operation(summary = "Mark the run's result as seen or dismissed")
    @APIResponses({
            @APIResponse(responseCode = "204", description = "No Content"),
            @APIResponse(responseCode = "404", description = "Not Found")})
    public Response seen(@PathParam("runId") String runId) {
        find(runId).seen();
        return Response.noContent().build();
    }

    private ArchiveRun find(String runId) {
        return runs.find(runId).orElseThrow(() -> new ProblemException(404, "Unknown archive run"));
    }
}
