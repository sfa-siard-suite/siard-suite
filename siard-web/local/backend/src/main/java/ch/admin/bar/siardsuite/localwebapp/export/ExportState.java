package ch.admin.bar.siardsuite.localwebapp.export;

import org.eclipse.microprofile.openapi.annotations.media.DiscriminatorMapping;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import com.fasterxml.jackson.annotation.JsonTypeName;

/**
 * Where an export stands, sent as the {@code state} event of its stream (design D9); {@link Done}, {@link Failed}
 * and {@link Cancelled} are final.
 */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "state")
@JsonSubTypes({
        @JsonSubTypes.Type(ExportState.Running.class),
        @JsonSubTypes.Type(ExportState.Done.class),
        @JsonSubTypes.Type(ExportState.Failed.class),
        @JsonSubTypes.Type(ExportState.Cancelled.class)
})
@Schema(oneOf = {ExportState.Running.class, ExportState.Done.class, ExportState.Failed.class,
        ExportState.Cancelled.class},
        discriminatorProperty = "state",
        discriminatorMapping = {
                @DiscriminatorMapping(value = "running", schema = ExportState.Running.class),
                @DiscriminatorMapping(value = "done", schema = ExportState.Done.class),
                @DiscriminatorMapping(value = "failed", schema = ExportState.Failed.class),
                @DiscriminatorMapping(value = "cancelled", schema = ExportState.Cancelled.class)
        })
public sealed interface ExportState {

    /** Rows done of all selected tables' rows in {@code percent}; {@code table} is the one being exported. */
    @JsonTypeName("running")
    @Schema(name = "ExportRunning")
    record Running(@Schema(required = true, minimum = "0", maximum = "100") int percent,
                   @Schema(required = true) String table,
                   @Schema(required = true) int tablesDone,
                   @Schema(required = true) int tablesTotal) implements ExportState {
    }

    /** All tables are written to {@code folder}. */
    @JsonTypeName("done")
    @Schema(name = "ExportDone")
    record Done(@Schema(required = true, description = "Absolute path of the target folder") String folder)
            implements ExportState {
    }

    /** The export failed and deleted what it wrote, unless {@code message} names what it could not delete. */
    @JsonTypeName("failed")
    @Schema(name = "ExportFailed")
    record Failed(@Schema(required = true) String message) implements ExportState {
    }

    /** The export was cancelled and deleted what it wrote. */
    @JsonTypeName("cancelled")
    @Schema(name = "ExportCancelled")
    record Cancelled() implements ExportState {
    }

    @JsonIgnore
    default boolean isFinal() {
        return !(this instanceof Running);
    }
}
