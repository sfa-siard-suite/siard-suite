package ch.admin.bar.siardsuite.webcore.error;

/**
 * A client error raised deliberately: its {@code detail} is written to the problem details as it
 * is, so it must be meant for the client and must never carry an exception message (design D9).
 * The one exception is a failed save with the cause {@code other}, whose detail is the system's
 * error text (design D15 of the change edit-archive-metadata).
 */
public class ProblemException extends RuntimeException {

    private final int status;
    private final String type;
    private final String problemCause;

    public ProblemException(int status, String detail) {
        this(status, null, detail, null);
    }

    /** {@code type} and {@code problemCause} may be null: no specific problem type, no cause. */
    public ProblemException(int status, String type, String detail, String problemCause) {
        super(detail, null, false, false);
        this.status = status;
        this.type = type;
        this.problemCause = problemCause;
    }

    public int status() {
        return status;
    }

    public String type() {
        return type;
    }

    public String detail() {
        return getMessage();
    }

    /** The problem details' {@code cause}, named so to keep it apart from {@link Throwable#getCause()}. */
    public String problemCause() {
        return problemCause;
    }
}
