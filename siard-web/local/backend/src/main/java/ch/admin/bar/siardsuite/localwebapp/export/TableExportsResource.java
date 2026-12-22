package ch.admin.bar.siardsuite.localwebapp.export;

import java.util.function.Consumer;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.sse.Sse;
import jakarta.ws.rs.sse.SseEventSink;

import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponses;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import ch.admin.bar.siardsuite.webcore.error.ProblemDetail;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;

/**
 * Table export of an open archive (spec local-web-table-export, design D8–D10): start, follow its state over a
 * stream of its own, cancel. Kept outside {@code /api/archives}, like Save as, because only the local app writes
 * to folders the user chooses.
 */
@Path("/api/archive-files/{archiveId}/exports")
public class TableExportsResource {

    static final String EVENT_NAME = "state";

    @Inject
    TableExports exports;

    @Inject
    ObjectMapper objectMapper;

    @POST
    @Consumes(MediaType.APPLICATION_JSON)
    @Produces(MediaType.APPLICATION_JSON)
    @Operation(summary = "Export tables of an open archive as HTML to a folder")
    @APIResponses({
            @APIResponse(responseCode = "202", description = "Started",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON,
                            schema = @Schema(implementation = ExportStarted.class))),
            @APIResponse(responseCode = "400", description = "Another format, no or an unknown table, or a folder "
                    + "that is relative, missing or not writable",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class))),
            @APIResponse(responseCode = "404", description = "No such archive",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class))),
            @APIResponse(responseCode = "409", description = "Type urn:siard-suite:export-target-exists: a page or "
                    + "LOB folder exists already, its path relative to the folder is the detail; type "
                    + "urn:siard-suite:export-running: an export of the archive is running",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class))),
            @APIResponse(responseCode = "503", description = "The archive is busy",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))})
    public Response start(@PathParam("archiveId") String archiveId, ExportRequest request) {
        Export export = exports.start(archiveId, request);
        return Response.accepted(new ExportStarted(export.id())).type(MediaType.APPLICATION_JSON).build();
    }

    @GET
    @Path("/{exportId}/events")
    @Produces(MediaType.SERVER_SENT_EVENTS)
    @Operation(summary = "The export's state: the current one first, then each change; ends after done, failed or "
            + "cancelled. Each event is named 'state'")
    @APIResponses({
            @APIResponse(responseCode = "200", content = @Content(
                    mediaType = MediaType.SERVER_SENT_EVENTS,
                    schema = @Schema(implementation = ExportState.class))),
            @APIResponse(responseCode = "404", description = "Not Found")})
    public void events(@PathParam("archiveId") String archiveId, @PathParam("exportId") String exportId,
                       @Context SseEventSink sink, @Context Sse sse) {
        Export export = exports.find(archiveId, exportId)
                .orElseThrow(() -> new ProblemException(404, TableExports.UNKNOWN_EXPORT));
        // closing the stream only unsubscribes; the export keeps running
        export.subscribe(new Consumer<>() {
            @Override
            public void accept(ExportState state) {
                try {
                    sink.send(sse.newEventBuilder().name(EVENT_NAME).data(json(state)).build())
                            .whenComplete((ignored, error) -> {
                                if (error != null) {
                                    export.unsubscribe(this);
                                } else if (state.isFinal()) {
                                    sink.close();
                                }
                            });
                } catch (IllegalStateException closed) {
                    export.unsubscribe(this);
                }
            }
        });
    }

    @DELETE
    @Path("/{exportId}")
    @Operation(summary = "Cancel a running export; it deletes what it wrote. A finished export is left as it is")
    @APIResponses({
            @APIResponse(responseCode = "204", description = "No Content"),
            @APIResponse(responseCode = "404", description = "Not Found")})
    public Response cancel(@PathParam("archiveId") String archiveId, @PathParam("exportId") String exportId) {
        if (!exports.cancel(archiveId, exportId)) {
            throw new ProblemException(404, TableExports.UNKNOWN_EXPORT);
        }
        return Response.noContent().build();
    }

    // sent as plain text like the preview's stream, so no content-type field ends up in the stream
    private String json(ExportState state) {
        try {
            return objectMapper.writerFor(ExportState.class).writeValueAsString(state);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("cannot serialise " + state, e);
        }
    }
}
