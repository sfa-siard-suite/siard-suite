package ch.admin.bar.siardsuite.localwebapp.preview;

/** Where a database preview stands; {@link Ready}, {@link Failed} and {@link Cancelled} are final. */
public sealed interface PreviewState {

    /** The structure is being loaded; {@code percent} from 0 to 100. */
    record Loading(int percent) implements PreviewState {
    }

    /** The structure can be browsed under {@code /api/archives/{archiveId}}. */
    record Ready(String archiveId) implements PreviewState {
    }

    /** The preview failed; {@code problem} is one of the {@link PreviewProblem} values. */
    record Failed(String problem) implements PreviewState {
    }

    /** The preview was cancelled before it was ready. */
    record Cancelled() implements PreviewState {
    }

    default boolean isFinal() {
        return !(this instanceof Loading);
    }
}
