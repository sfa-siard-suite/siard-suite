package ch.admin.bar.siardsuite.localwebapp.recent;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

import java.time.Instant;

/**
 * A recently opened archive as exposed by the API. {@code fileName} and {@code folder} are split
 * on the agent, which knows the OS separator (add-recent-files design D3).
 *
 * @param id       stable identifier, kept when the file is opened again
 * @param path     absolute, normalised path in the agent's OS notation
 * @param fileName last path element
 * @param folder   parent folder, null for a root
 * @param openedAt when the file was last opened
 */
@Schema(description = "A recently opened archive")
public record RecentFile(
        @Schema(required = true) long id,
        @Schema(required = true) String path,
        @Schema(required = true) String fileName,
        String folder,
        @Schema(required = true) Instant openedAt) {
}
