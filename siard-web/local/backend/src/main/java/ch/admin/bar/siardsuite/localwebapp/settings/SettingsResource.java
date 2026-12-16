package ch.admin.bar.siardsuite.localwebapp.settings;

import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponses;

import java.util.Set;

/**
 * The user's settings of the local app (design D2): for now only the interface language. Session
 * checks apply through the agent's request filters; store failures become a problem-details 500.
 */
@Path("/api/settings")
public class SettingsResource {

    private static final Set<String> LANGUAGES = Set.of("de", "fr", "it", "en");

    @Inject
    SettingsStore store;

    @GET
    @Produces(MediaType.APPLICATION_JSON)
    @Operation(summary = "The stored settings")
    public Settings get() {
        return new Settings(store.language().orElse(null));
    }

    @PUT
    @Path("/language")
    @Consumes(MediaType.APPLICATION_JSON)
    @Operation(summary = "Store the interface language")
    @APIResponses({
            @APIResponse(responseCode = "204", description = "Stored"),
            @APIResponse(responseCode = "400", description = "Not one of de, fr, it, en")})
    public void setLanguage(LanguageRequest request) {
        String language = request == null ? null : request.language();
        if (language == null || !LANGUAGES.contains(language)) {
            throw new ProblemException(400, "Unsupported language");
        }
        store.setLanguage(language);
    }

    @Schema(description = "The user's settings")
    public record Settings(
            @Schema(required = true, nullable = true, enumeration = {"de", "fr", "it", "en"},
                    description = "Interface language; null until the user chooses one") String language) {
    }

    @Schema(description = "A new interface language")
    public record LanguageRequest(
            @Schema(required = true, enumeration = {"de", "fr", "it", "en"}) String language) {
    }
}
