package ch.admin.bar.siardsuite.webcore.error;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/**
 * RFC 9457 problem details, the body of every error response (design D10 of the archived change add-local-web-app-setup).
 * {@code cause} names why a save failed (design D15 of the change edit-archive-metadata) and is absent otherwise.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ProblemDetail(@Schema(required = true) String type, @Schema(required = true) String title,
                            @Schema(required = true) int status, String detail,
                            @Schema(enumeration = {"missing", "read-only", "disk-full", "in-use", "other"})
                            String cause) {

    public static final String MEDIA_TYPE = "application/problem+json";
    static final String NO_TYPE = "about:blank";

    public static ProblemDetail of(int status, String detail) {
        return of(status, null, detail, null);
    }

    /** {@code type} and {@code cause} may be null: no specific problem type, no cause. */
    public static ProblemDetail of(int status, String type, String detail, String cause) {
        Response.Status known = Response.Status.fromStatusCode(status);
        String title = known != null ? known.getReasonPhrase() : "HTTP " + status;
        return new ProblemDetail(type != null ? type : NO_TYPE, title, status, detail, cause);
    }
}
