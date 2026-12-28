package ch.admin.bar.siardsuite.localwebapp.archiving;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import com.fasterxml.jackson.annotation.JsonTypeName;
import org.eclipse.microprofile.openapi.annotations.media.DiscriminatorMapping;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** Where an archive run stands (design D3); {@link Done}, {@link Failed} and {@link Cancelled} are final. */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "state")
@JsonSubTypes({
        @JsonSubTypes.Type(ArchiveRunState.Running.class),
        @JsonSubTypes.Type(ArchiveRunState.Done.class),
        @JsonSubTypes.Type(ArchiveRunState.Failed.class),
        @JsonSubTypes.Type(ArchiveRunState.Cancelled.class)
})
@Schema(oneOf = {ArchiveRunState.Running.class, ArchiveRunState.Done.class, ArchiveRunState.Failed.class,
        ArchiveRunState.Cancelled.class},
        discriminatorProperty = "state",
        discriminatorMapping = {
                @DiscriminatorMapping(value = "running", schema = ArchiveRunState.Running.class),
                @DiscriminatorMapping(value = "done", schema = ArchiveRunState.Done.class),
                @DiscriminatorMapping(value = "failed", schema = ArchiveRunState.Failed.class),
                @DiscriminatorMapping(value = "cancelled", schema = ArchiveRunState.Cancelled.class)
        })
public sealed interface ArchiveRunState {

    /** The structure is read again; a full run's first phase. */
    String STRUCTURE = "structure";
    /** The records are read table by table. */
    String RECORDS = "records";
    /** The preview's structure is written with the metadata; the only phase of a metadata run. */
    String SAVING = "saving";

    /** {@code percent} of the phase; {@code schema} and {@code table} name the table being read, if any. */
    @JsonTypeName("running")
    @Schema(name = "ArchiveRunRunning")
    record Running(@Schema(required = true, enumeration = {STRUCTURE, RECORDS, SAVING}) String phase,
                   @Schema(required = true, minimum = "0", maximum = "100") int percent,
                   String schema,
                   String table,
                   @Schema(required = true) int tablesDone,
                   @Schema(required = true) int tablesTotal,
                   @Schema(required = true) boolean cancelling) implements ArchiveRunState {
    }

    /** The archive is complete; {@code records} is its number of records, absent after a metadata run. */
    @JsonTypeName("done")
    @Schema(name = "ArchiveRunDone")
    record Done(Long records) implements ArchiveRunState {
    }

    /** The run failed; {@code schema} and {@code table} name the table that was being read, if any. */
    @JsonTypeName("failed")
    @Schema(name = "ArchiveRunFailed")
    record Failed(@Schema(required = true, enumeration = {ArchiveRunProblem.CONNECTION_LOST,
            ArchiveRunProblem.ACCESS_DENIED, ArchiveRunProblem.DISK_FULL, ArchiveRunProblem.TARGET_NOT_WRITABLE,
            ArchiveRunProblem.LOB_FOLDER_NOT_WRITABLE, ArchiveRunProblem.OTHER}) String problem,
                  String schema,
                  String table) implements ArchiveRunState {
    }

    @JsonTypeName("cancelled")
    @Schema(name = "ArchiveRunCancelled")
    record Cancelled() implements ArchiveRunState {
    }

    @JsonIgnore
    default boolean isFinal() {
        return !(this instanceof Running);
    }
}
