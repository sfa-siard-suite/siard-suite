package ch.admin.bar.siardsuite.localwebapp.archiving;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** Answer of {@code POST /api/archive-runs}. */
public record ArchiveRunStarted(@Schema(required = true) String runId) {
}
