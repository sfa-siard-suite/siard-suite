package ch.admin.bar.siardsuite.localwebapp.preview;

/** Why a preview failed, as sent in its {@code failed} event. */
public final class PreviewProblem {

    public static final String WRONG_CREDENTIALS = "wrong-credentials";
    public static final String UNKNOWN_HOST = "unknown-host";
    public static final String UNREACHABLE = "unreachable";
    public static final String OTHER = "other";

    private PreviewProblem() {
    }

    /** Classifies a failure of connecting or loading (design D6). */
    static String of(Throwable failure) {
        return OTHER;
    }
}
