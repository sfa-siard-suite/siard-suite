package ch.admin.bar.siardsuite.remotewebapp.support;

import ch.admin.bar.siardsuite.remotewebapp.web.ScopeCookie;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveId;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveScope;
import io.restassured.response.Response;

import java.io.IOException;
import java.nio.file.Path;
import java.util.List;

import static io.restassured.RestAssured.given;

/** Scope cookies as a browser gets them, and archives registered in their scope (design D8). */
public final class Scopes {

    private Scopes() {
    }

    /** The {@code Set-Cookie} headers of the response that set the scope cookie. */
    public static List<String> scopeCookies(Response response) {
        return response.headers().getValues("Set-Cookie").stream()
                .filter(header -> header.startsWith(ScopeCookie.NAME + "="))
                .toList();
    }

    /** The value of the scope cookie a fresh browser session gets from the start page. */
    public static String newScope() {
        List<String> cookies = scopeCookies(given().get("/"));
        if (cookies.size() != 1) {
            throw new IllegalStateException("expected one scope cookie, got " + cookies);
        }
        return cookies.get(0).substring(ScopeCookie.NAME.length() + 1).split(";", 2)[0];
    }

    public static ArchiveId registerSample(ArchiveRegistry registry, String scope) throws IOException {
        Path sample = Path.of(System.getProperty("siard.testfiles"), "sample.siard");
        return registry.register(new ArchiveScope(scope), sample, () -> { });
    }
}
