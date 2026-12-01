package ch.admin.bar.siardsuite.remotewebapp.web;

import io.vertx.core.http.Cookie;
import io.vertx.core.http.CookieSameSite;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.regex.Pattern;

/**
 * The anonymous archive scope of a browser session (remote web app design D1): the value of the
 * {@code __Host-siard_scope} cookie, 16 random bytes in base64url without padding. There is no
 * server-side session; any well-formed value names a scope.
 */
public final class ScopeCookie {

    /** The {@code __Host-} prefix makes the browser require Secure, Path=/ and no Domain. */
    public static final String NAME = "__Host-siard_scope";

    private static final int BYTES = 16;
    private static final Pattern WELL_FORMED = Pattern.compile("[A-Za-z0-9_-]{22}");
    private static final SecureRandom RANDOM = new SecureRandom();

    private ScopeCookie() {
    }

    public static boolean isWellFormed(String value) {
        return value != null && WELL_FORMED.matcher(value).matches();
    }

    /**
     * A new cookie with a fresh random value; no Max-Age or Expires, so it ends with the browser session.
     * Lax, not Strict: a link from another site must not arrive without the cookie and replace the scope
     * of open tabs; {@code /api} is guarded by the Fetch Metadata check instead.
     */
    static Cookie issue() {
        byte[] value = new byte[BYTES];
        RANDOM.nextBytes(value);
        return Cookie.cookie(NAME, Base64.getUrlEncoder().withoutPadding().encodeToString(value))
                .setPath("/")
                .setSecure(true)
                .setHttpOnly(true)
                .setSameSite(CookieSameSite.LAX);
    }
}
