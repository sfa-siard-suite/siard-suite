package ch.admin.bar.siardsuite.localwebapp.recent;

import ch.admin.bar.siardsuite.webcore.error.ProblemDetail;
import jakarta.inject.Inject;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponses;

import java.util.List;

/**
 * Recently opened archives of the local app (add-recent-files design D5): list and remove. Opens
 * are recorded by {@code ArchiveFilesResource}. Session checks apply through the agent's request
 * filters; store failures become a generic problem-details 500.
 */
@Path("/api/recent-files")
public class RecentFilesResource {

    private static final String UNKNOWN_RECENT_FILE = "Unknown recent file";

    @Inject
    RecentFileStore store;

    @GET
    @Produces(MediaType.APPLICATION_JSON)
    @Operation(summary = "All recently opened archives, most recent first")
    public List<RecentFile> list() {
        return store.list();
    }

    @DELETE
    @Path("/{id}")
    @Operation(summary = "Remove an entry from the list; the file itself is not touched")
    @APIResponses({
            @APIResponse(responseCode = "204", description = "Removed"),
            @APIResponse(responseCode = "404", description = "Not Found")})
    public Response delete(@PathParam("id") String id) {
        long recentFileId;
        try {
            recentFileId = Long.parseLong(id);
        } catch (NumberFormatException e) {
            return notFound();
        }
        return store.delete(recentFileId) ? Response.noContent().build() : notFound();
    }

    private static Response notFound() {
        return Response.status(404)
                .type(ProblemDetail.MEDIA_TYPE)
                .entity(ProblemDetail.of(404, UNKNOWN_RECENT_FILE))
                .build();
    }
}
