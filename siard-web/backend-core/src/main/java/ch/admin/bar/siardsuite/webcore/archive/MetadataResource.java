package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ChangeDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.MetadataSearchDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.MetadataSearchRequest;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SaveMetadataRequest;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SavedDto;
import ch.admin.bar.siardsuite.webcore.error.ProblemDetail;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;

import java.io.IOException;
import java.util.List;

/**
 * Saves metadata changes into the archive file (spec archive-metadata-editing, "Save writes the changes into the
 * archive file"; design D3, D5 of the change edit-archive-metadata) and searches the metadata (spec
 * archive-metadata-search; design D4 of the change add-metadata-search).
 */
@Path("/api/archives/{archiveId}/metadata")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class MetadataResource {

    @Inject
    ArchiveRegistry registry;

    @Context
    ContainerRequestContext request;

    @PathParam("archiveId")
    String archiveId;

    @POST
    @APIResponse(responseCode = "200", content = @Content(schema = @Schema(implementation = SavedDto.class)))
    @APIResponse(responseCode = "400", description = "Malformed request", content = @Content(
            mediaType = ProblemDetail.MEDIA_TYPE, schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(responseCode = "404", description = "No such archive", content = @Content(
            mediaType = ProblemDetail.MEDIA_TYPE, schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(responseCode = "409", description = "Type urn:siard-suite:archive-changed: the file changed",
            content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                    schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(responseCode = "422", description = "SIARD 1.0, an invalid change, or cause read-only",
            content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                    schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(responseCode = "500", description = "The save failed, with a cause; type "
            + "urn:siard-suite:archive-not-reopened if the archive was closed", content = @Content(
            mediaType = ProblemDetail.MEDIA_TYPE, schema = @Schema(implementation = ProblemDetail.class)))
    public SavedDto save(SaveMetadataRequest body) {
        if (body == null || body.revision() == null || body.changes() == null || body.changes().contains(null)) {
            throw new ProblemException(400, "revision and changes are required");
        }
        String revision = registry.saveMetadata(ArchiveScopeFilter.scopeOf(request), new ArchiveId(archiveId),
                body.revision(), body.changes());
        return new SavedDto(revision);
    }

    /**
     * Searches the archive's metadata with the browser's unsaved changes in place of the saved values; reads only,
     * so it holds the archive for the in-memory walk alone.
     */
    @POST
    @Path("/search")
    @APIResponse(responseCode = "200", content = @Content(schema = @Schema(implementation = MetadataSearchDto.class)))
    @APIResponse(responseCode = "400", description = "Blank q, negative offset or an invalid change", content = @Content(
            mediaType = ProblemDetail.MEDIA_TYPE, schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(responseCode = "404", description = "No such archive", content = @Content(
            mediaType = ProblemDetail.MEDIA_TYPE, schema = @Schema(implementation = ProblemDetail.class)))
    public MetadataSearchDto search(MetadataSearchRequest body) throws IOException {
        if (body == null || body.q() == null || body.q().isBlank()) {
            throw new ProblemException(400, "q must not be blank");
        }
        long offset = body.offset() == null ? 0 : body.offset();
        if (offset < 0) {
            throw new ProblemException(400, "offset must not be negative");
        }
        List<ChangeDto> changes = body.changes() == null ? List.of() : body.changes();
        if (changes.contains(null)) {
            throw new ProblemException(400, "changes must not contain null");
        }
        try (ArchiveLease lease = registry.acquire(ArchiveScopeFilter.scopeOf(request), new ArchiveId(archiveId))) {
            return MetadataSearch.page(MetadataSearch.search(lease.archive(), body.q(), changes), offset,
                    MetadataSearch.BATCH);
        }
    }
}
