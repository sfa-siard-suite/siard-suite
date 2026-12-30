package ch.admin.bar.siardsuite.localwebapp.events;

import ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunSummary;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonTypeName;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/**
 * The agent's current archive run: sent after {@code connected} on every new stream, and again after each change.
 *
 * @param run null if there has been no run
 */
@JsonTypeName(ArchiveRunEvent.TYPE)
public record ArchiveRunEvent(
        @JsonInclude(JsonInclude.Include.ALWAYS)
        @Schema(required = true, nullable = true)
        ArchiveRunSummary run) implements AgentEvent {
    public static final String TYPE = "archiveRun";
}
