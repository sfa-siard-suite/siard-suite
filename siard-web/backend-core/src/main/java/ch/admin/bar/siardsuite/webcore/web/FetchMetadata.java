package ch.admin.bar.siardsuite.webcore.web;

/**
 * The Fetch Metadata rule shared by the web apps (remote web app design D2). The core registers no
 * filter of its own: each app calls this from its own router handler on {@code /api/*}.
 */
public final class FetchMetadata {

    /** Request header the browser sets itself; page scripts cannot set or change it. */
    public static final String SEC_FETCH_SITE = "Sec-Fetch-Site";

    private FetchMetadata() {
    }

    /*
     * A SameSite=Strict cookie also travels with requests from other pages of the same site: for
     * the local app every 127.0.0.1 port is the same site (another local server, or another user's
     * on a shared terminal server), for the remote app every host under the same registrable domain.
     * Browsers label each request with Sec-Fetch-Site: the app's own pages send "same-origin",
     * a page of another origin of the same site "same-site", a foreign site "cross-site"; "none" is
     * a navigation the user started. Requests without the header come from non-browser clients,
     * which cannot carry the user's cookie.
     */
    public static boolean isFromOwnPage(String secFetchSite) {
        return secFetchSite == null || "same-origin".equals(secFetchSite) || "none".equals(secFetchSite);
    }
}
