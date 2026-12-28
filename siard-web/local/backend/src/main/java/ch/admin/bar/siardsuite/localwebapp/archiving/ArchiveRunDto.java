package ch.admin.bar.siardsuite.localwebapp.archiving;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

import java.util.List;

/** Answer of {@code GET /api/archive-runs/{runId}}. */
@Schema(name = "ArchiveRun")
public record ArchiveRunDto(
        @Schema(required = true) String runId,
        @Schema(required = true) String previewId,
        @Schema(required = true) String dbName,
        @Schema(required = true, enumeration = {ArchiveRunRequest.FULL, ArchiveRunRequest.METADATA}) String kind,
        @Schema(required = true, description = "The file the user chose") String requestedPath,
        @Schema(required = true, description = "The file that is written") String path,
        @Schema(required = true) EnteredMetadata metadata,
        @Schema(required = true) boolean storeLobsExternally,
        @Schema(description = "As requested: the chosen parent folder for large objects, for example /mnt/share; "
                + "absent if none was chosen")
        String lobParentFolder,
        @Schema(required = true) boolean viewsAsTables,
        @Schema(required = true, description = "Whether the result was seen or dismissed") boolean seen,
        @Schema(required = true) ArchiveRunState state,
        @Schema(required = true, description = "The records per table once a full run is done, otherwise empty")
        List<TableRecords> tables,
        @Schema(description = "The result: the path of the folder in which this archive's large objects were stored, "
                + "for example /mnt/share/mydb_lobs. Absent until the run is done, and if no large objects were "
                + "stored in a folder")
        String writtenLobFolder) {

    /** The number of records archived of a table. */
    @Schema(name = "ArchiveRunTable")
    public record TableRecords(@Schema(required = true) String schema, @Schema(required = true) String table,
                               @Schema(required = true) long records) {
    }
}
