package ch.admin.bar.siardsuite.localwebapp.preview;

import ch.admin.bar.siardsuite.webcore.error.ProblemDetail;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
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

import java.util.function.Consumer;

/**
 * The database preview (design D1, D4, D5): start, follow its state over a stream of its own,
 * cancel or close. Session, Host and {@code Sec-Fetch-Site} checks apply through the agent's
 * request filters.
 */
@Path("/api/database-previews")
public class DatabasePreviewsResource {

    static final String EVENT_NAME = "state";
    private static final String UNKNOWN_PREVIEW = "Unknown database preview";

    @Inject
    DatabasePreviews previews;

    @Inject
    ObjectMapper objectMapper;

    @POST
    @Consumes(MediaType.APPLICATION_JSON)
    @Produces(MediaType.APPLICATION_JSON)
    @Operation(summary = "Start loading a database's structure; closes an earlier preview")
    @APIResponses({
            @APIResponse(responseCode = "202", description = "Accepted",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON,
                            schema = @Schema(implementation = PreviewStarted.class))),
            @APIResponse(responseCode = "400", description = "Bad Request"),
            @APIResponse(responseCode = "409", description = "Type urn:siard-suite:archive-run-running: a database is "
                    + "being archived",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))})
    public Response start(PreviewRequest request) {
        String problem = request == null ? "body is required" : request.problem().orElse(null);
        if (problem != null) {
            return Response.status(400).type(ProblemDetail.MEDIA_TYPE)
                    .entity(ProblemDetail.of(400, problem)).build();
        }
        Preview preview = previews.start(request);
        return Response.accepted(new PreviewStarted(preview.id())).type(MediaType.APPLICATION_JSON).build();
    }

    @GET
    @Path("/{previewId}/events")
    @Produces(MediaType.SERVER_SENT_EVENTS)
    @Operation(summary = "The preview's state: the current one first, then each change; "
            + "ends after ready, failed or cancelled. Each event is named 'state'")
    @APIResponses({
            @APIResponse(responseCode = "200", content = @Content(
                    mediaType = MediaType.SERVER_SENT_EVENTS,
                    schema = @Schema(implementation = PreviewState.class))),
            @APIResponse(responseCode = "404", description = "Not Found")})
    public void events(@PathParam("previewId") String previewId, @Context SseEventSink sink, @Context Sse sse) {
        Preview preview = previews.find(previewId).orElseThrow(() -> new ProblemException(404, UNKNOWN_PREVIEW));
        // closing the stream only unsubscribes; the preview keeps loading
        preview.subscribe(new Consumer<>() {
            @Override
            public void accept(PreviewState state) {
                try {
                    sink.send(sse.newEventBuilder().name(EVENT_NAME).data(json(state)).build())
                            .whenComplete((ignored, error) -> {
                                if (error != null) {
                                    preview.unsubscribe(this);
                                } else if (state.isFinal()) {
                                    sink.close();
                                }
                            });
                } catch (IllegalStateException closed) {
                    preview.unsubscribe(this);
                }
            }
        });
    }

    @DELETE
    @Path("/{previewId}")
    @Operation(summary = "Cancel a loading preview or close a ready one")
    @APIResponses({
            @APIResponse(responseCode = "204", description = "No Content"),
            @APIResponse(responseCode = "404", description = "Not Found"),
            @APIResponse(responseCode = "409", description = "Type urn:siard-suite:archive-run-running: a database is "
                    + "being archived",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))})
    public Response delete(@PathParam("previewId") String previewId) {
        if (!previews.delete(previewId)) {
            throw new ProblemException(404, UNKNOWN_PREVIEW);
        }
        return Response.noContent().build();
    }

    // sent as plain text like /api/events, so no content-type field ends up in the stream
    private String json(PreviewState state) {
        try {
            return objectMapper.writerFor(PreviewState.class).writeValueAsString(state);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("cannot serialise " + state, e);
        }
    }
}
