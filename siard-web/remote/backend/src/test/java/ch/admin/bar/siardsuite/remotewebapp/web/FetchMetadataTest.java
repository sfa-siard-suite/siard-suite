package ch.admin.bar.siardsuite.remotewebapp.web;

import ch.admin.bar.siardsuite.remotewebapp.support.Scopes;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveId;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.io.IOException;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.startsWith;

/**
 * Spec requirement "Requests from other pages are refused" (design D2). Every request carries a
 * valid scope cookie, as the browser would attach it, so only the Sec-Fetch-Site header decides.
 */
@QuarkusTest
class FetchMetadataTest {

    @Inject
    ArchiveRegistry registry;

    @AfterEach
    void closeAll() {
        registry.closeAll();
    }

    @Test
    void requestFromTheAppsOwnPage() throws IOException {
        String scope = Scopes.newScope();
        ArchiveId id = Scopes.registerSample(registry, scope);

        given().cookie(ScopeCookie.NAME, scope).header("Sec-Fetch-Site", "same-origin")
                .delete("/api/archives/" + id.value())
                .then().statusCode(204);
    }

    @Test
    void requestWithoutFetchMetadata() {
        given().cookie(ScopeCookie.NAME, Scopes.newScope())
                .get("/api/archives/unknown-id")
                .then().statusCode(404);
    }

    @ParameterizedTest
    @ValueSource(strings = {"same-site", "cross-site"})
    void requestFromAnotherPageIsRefused(String site) throws IOException {
        String scope = Scopes.newScope();
        ArchiveId id = Scopes.registerSample(registry, scope);

        given().cookie(ScopeCookie.NAME, scope).header("Sec-Fetch-Site", site)
                .delete("/api/archives/" + id.value())
                .then().statusCode(403).contentType(startsWith("application/problem+json"));
        given().cookie(ScopeCookie.NAME, scope).header("Sec-Fetch-Site", "same-origin")
                .get("/api/archives/" + id.value())
                .then().statusCode(200);
    }
}
