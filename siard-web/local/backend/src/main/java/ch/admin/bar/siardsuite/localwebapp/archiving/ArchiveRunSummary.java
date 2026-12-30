package ch.admin.bar.siardsuite.localwebapp.archiving;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/**
 * The run as every window's event stream sends it (design D2): without the entered metadata and the records per
 * table, which only {@code GET /api/archive-runs/{runId}} answers.
 */
@Schema(name = "ArchiveRunSummary")
public record ArchiveRunSummary(
        @Schema(required = true) String runId,
        @Schema(required = true) String dbName,
        @Schema(required = true, enumeration = {ArchiveRunRequest.FULL, ArchiveRunRequest.METADATA}) String kind,
        @Schema(required = true, description = "The file that is written") String path,
        @Schema(required = true, description = "Whether the result was seen or dismissed") boolean seen,
        @Schema(required = true) ArchiveRunState state) {
}
