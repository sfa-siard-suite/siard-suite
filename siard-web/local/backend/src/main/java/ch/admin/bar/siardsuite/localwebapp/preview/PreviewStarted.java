package ch.admin.bar.siardsuite.localwebapp.preview;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** Answer of {@code POST /api/database-previews}. */
public record PreviewStarted(@Schema(required = true) String previewId) {
}
