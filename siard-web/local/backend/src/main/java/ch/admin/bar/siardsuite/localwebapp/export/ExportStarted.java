package ch.admin.bar.siardsuite.localwebapp.export;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** The id under which a started export's state can be followed and the export cancelled. */
@Schema(description = "A started export")
public record ExportStarted(@Schema(required = true) String exportId) {
}
