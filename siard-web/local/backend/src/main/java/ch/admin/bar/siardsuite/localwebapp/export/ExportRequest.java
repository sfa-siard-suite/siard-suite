package ch.admin.bar.siardsuite.localwebapp.export;

import java.util.List;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** What to export and where (spec local-web-table-export, "Starting an export"). */
@Schema(description = "An export request")
public record ExportRequest(
        @Schema(required = true, enumeration = {"html"}, description = "The format; only html for now") String format,
        @Schema(required = true, description = "Absolute path of an existing folder to export to") String folder,
        @Schema(required = true, description = "The tables to export, at least one") List<ExportTable> tables) {

    /** A table by the names of its schema and itself. */
    @Schema(name = "ExportTable", description = "A table by its schema's and its own name")
    public record ExportTable(@Schema(required = true) String schema, @Schema(required = true) String table) {
    }
}
