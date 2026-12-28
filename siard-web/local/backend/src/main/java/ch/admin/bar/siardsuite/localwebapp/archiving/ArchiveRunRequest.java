package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siardsuite.localwebapp.files.FilePaths;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

import java.nio.file.Files;
import java.nio.file.Path;

/** Request body of {@code POST /api/archive-runs} (design D1). */
@Schema(description = "What to archive and where")
public record ArchiveRunRequest(
        @Schema(required = true, description = "A ready database preview") String previewId,
        @Schema(required = true, enumeration = {FULL, METADATA},
                description = "The whole database, or only its structure and metadata") String kind,
        @Schema(required = true, description = "Absolute path of the archive file") String path,
        @Schema(required = true) EnteredMetadata metadata,
        @Schema(required = true, description = "Store large objects in a folder of their own; full only")
        boolean storeLobsExternally,
        @Schema(description = "Absolute path of the folder in which that folder is created; absent: next to the "
                + "archive file") String lobFolder,
        @Schema(required = true, description = "Archive views as tables; full only") boolean viewsAsTables) {

    static final String FULL = "full";
    static final String METADATA = "metadata";

    /**
     * The target file of a well-formed request.
     *
     * @throws ProblemException 400 for a malformed one
     */
    Path checkedTarget() {
        if (previewId == null) {
            throw new ProblemException(400, "previewId is required");
        }
        if (!FULL.equals(kind) && !METADATA.equals(kind)) {
            throw new ProblemException(400, "kind must be full or metadata");
        }
        if (metadata == null || isBlank(metadata.dataOwner()) || isBlank(metadata.dataOriginTimespan())) {
            throw new ProblemException(400, "metadata with dataOwner and dataOriginTimespan is required");
        }
        if (lobFolder != null) {
            if (!storeLobsExternally) {
                throw new ProblemException(400, "lobFolder requires storeLobsExternally");
            }
            FilePaths.parse(lobFolder);
        }
        Path target = FilePaths.parse(path);
        if (target.getFileName() == null || Files.isDirectory(target)) {
            throw new ProblemException(400, "The path is not a file");
        }
        return target;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
