package ch.admin.bar.siardsuite.localwebapp.files;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponses;

import ch.admin.bar.siardsuite.localwebapp.files.ArchiveFilesResource.OpenedArchive;
import ch.admin.bar.siardsuite.localwebapp.web.LocalScopeResolver;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ChangeDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveId;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import ch.admin.bar.siardsuite.webcore.error.ProblemDetail;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;

/**
 * Save as (design D6 of the change edit-archive-metadata): writes an open archive with metadata changes to a new
 * local file and opens that file in the archive's place. Kept outside {@code /api/archives}, whose paths must equal
 * the backend core's, because only the local app writes to paths the user chooses.
 */
@Singleton
@jakarta.ws.rs.Path("/api/archive-files/{archiveId}/save-as")
public class SaveAsResource {

    @Inject
    ArchiveRegistry registry;

    @Inject
    LocalScopeResolver scopes;

    @Inject
    ArchiveFilesResource archiveFiles;

    @POST
    @Consumes(MediaType.APPLICATION_JSON)
    @Produces(MediaType.APPLICATION_JSON)
    @Operation(summary = "Write an open archive with metadata changes to a new file and open that file instead")
    @APIResponses({
            @APIResponse(responseCode = "201", description = "Written and opened; the source archive is closed",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON,
                            schema = @Schema(implementation = OpenedArchive.class))),
            @APIResponse(responseCode = "400", description = "Malformed request, relative path or a folder",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class))),
            @APIResponse(responseCode = "404", description = "No such archive",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class))),
            @APIResponse(responseCode = "409", description = "Type urn:siard-suite:archive-changed: the file "
                    + "changed and acceptChangedFile is not set; type urn:siard-suite:target-open: the target is "
                    + "another open archive",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class))),
            @APIResponse(responseCode = "422", description = "SIARD 1.0, an invalid change, the archive's own "
                    + "file as the target, or cause read-only",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class))),
            @APIResponse(responseCode = "500", description = "Writing or opening the copy failed, with a cause",
                    content = @Content(mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))})
    public Response saveAs(@PathParam("archiveId") String archiveId, SaveAsRequest body) {
        if (body == null || body.revision() == null || body.changes() == null || body.changes().contains(null)) {
            throw new ProblemException(400, "path, revision and changes are required");
        }
        Path target = FilePaths.parse(body.path());
        if (Files.isDirectory(target)) {
            throw new ProblemException(400, ArchiveFilesResource.NOT_A_FILE);
        }
        ArchiveId id = registry.saveAs(scopes.scope(), new ArchiveId(archiveId), body.revision(),
                Boolean.TRUE.equals(body.acceptChangedFile()), body.changes(), target);
        return archiveFiles.created(target, id);
    }

    /** The target file, the archive's revision as loaded and the changes to write. */
    @Schema(description = "A Save as request")
    public record SaveAsRequest(
            @Schema(required = true, description = "Absolute path of the new file") String path,
            @Schema(required = true, description = "The archive's revision the changes were made on") String revision,
            @Schema(description = "Write even if the archive file changed on disk since revision")
            Boolean acceptChangedFile,
            @Schema(required = true) List<ChangeDto> changes) {
    }
}
