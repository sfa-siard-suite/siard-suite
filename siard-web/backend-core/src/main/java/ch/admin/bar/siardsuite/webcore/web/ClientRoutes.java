package ch.admin.bar.siardsuite.webcore.web;

/**
 * The rule both web apps' SPA fallback uses to decide which GET paths are client-side routes and
 * get {@code index.html}. Only paths without an extension in the last segment fall back, so static
 * files are never shadowed and a mistyped {@code .js} stays a 404; {@code /}, {@code /api},
 * {@code /q} and the app's own server paths never do.
 */
public final class ClientRoutes {

    private ClientRoutes() {
    }

    /** @param serverPaths the app's server paths beyond {@code /api} and {@code /q}, e.g. {@code /launch} */
    public static boolean isClientRoute(String path, String... serverPaths) {
        if (path.equals("/") || isUnder(path, "/api") || isUnder(path, "/q")) {
            return false;
        }
        for (String serverPath : serverPaths) {
            if (isUnder(path, serverPath)) {
                return false;
            }
        }
        String lastSegment = path.substring(path.lastIndexOf('/') + 1);
        return !lastSegment.contains(".");
    }

    private static boolean isUnder(String path, String prefix) {
        return path.equals(prefix) || path.startsWith(prefix + "/");
    }
}
