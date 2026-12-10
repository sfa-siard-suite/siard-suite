package ch.admin.bar.siardsuite.localwebapp.preview;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import com.fasterxml.jackson.annotation.JsonTypeName;
import org.eclipse.microprofile.openapi.annotations.media.DiscriminatorMapping;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/**
 * Where a database preview stands, sent as the {@code state} event of its stream (design D4);
 * {@link Ready}, {@link Failed} and {@link Cancelled} are final. Jackson writes the {@code state}
 * property from {@link JsonSubTypes}; the {@link Schema} mapping gives the frontend the literal.
 */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "state")
@JsonSubTypes({
        @JsonSubTypes.Type(PreviewState.Loading.class),
        @JsonSubTypes.Type(PreviewState.Ready.class),
        @JsonSubTypes.Type(PreviewState.Failed.class),
        @JsonSubTypes.Type(PreviewState.Cancelled.class)
})
@Schema(oneOf = {PreviewState.Loading.class, PreviewState.Ready.class, PreviewState.Failed.class,
        PreviewState.Cancelled.class},
        discriminatorProperty = "state",
        discriminatorMapping = {
                @DiscriminatorMapping(value = "loading", schema = PreviewState.Loading.class),
                @DiscriminatorMapping(value = "ready", schema = PreviewState.Ready.class),
                @DiscriminatorMapping(value = "failed", schema = PreviewState.Failed.class),
                @DiscriminatorMapping(value = "cancelled", schema = PreviewState.Cancelled.class)
        })
public sealed interface PreviewState {

    /** The structure is being loaded; {@code percent} from 0 to 100. */
    @JsonTypeName("loading")
    @Schema(name = "PreviewLoading")
    record Loading(@Schema(required = true, minimum = "0", maximum = "100") int percent) implements PreviewState {
    }

    /** The structure can be browsed under {@code /api/archives/{archiveId}}. */
    @JsonTypeName("ready")
    @Schema(name = "PreviewReady")
    record Ready(@Schema(required = true) String archiveId) implements PreviewState {
    }

    /** The preview failed; {@code problem} is one of the {@link PreviewProblem} values. */
    @JsonTypeName("failed")
    @Schema(name = "PreviewFailed")
    record Failed(@Schema(required = true, enumeration = {PreviewProblem.WRONG_CREDENTIALS,
            PreviewProblem.UNKNOWN_HOST, PreviewProblem.UNREACHABLE, PreviewProblem.OTHER}) String problem)
            implements PreviewState {
    }

    /** The preview was cancelled before it was ready. */
    @JsonTypeName("cancelled")
    @Schema(name = "PreviewCancelled")
    record Cancelled() implements PreviewState {
    }

    @JsonIgnore
    default boolean isFinal() {
        return !(this instanceof Loading);
    }
}
