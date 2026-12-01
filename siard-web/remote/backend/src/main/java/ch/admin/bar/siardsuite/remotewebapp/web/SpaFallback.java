package ch.admin.bar.siardsuite.remotewebapp.web;

import io.vertx.ext.web.Router;
import io.vertx.ext.web.RoutingContext;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;

/**
 * Serves {@code index.html} for client-side routes, so a reload or deep link works (copied from
 * the local app, remote web app design D5). It runs after the request filters but before static
 * files and REST, which answers every unmatched path with a 404 itself (a problem response under {@code /api/}).
 * Only GET requests to paths without an extension in the last segment are rerouted, so static
 * files are never shadowed and a mistyped {@code .js} stays a 404; the app's own paths
 * ({@code /api}, {@code /q}) never fall back.
 */
@ApplicationScoped
public class SpaFallback {

    void register(@Observes Router router) {
        router.get().order(Integer.MIN_VALUE + 2).handler(this::fallBackToIndex);
    }

    private void fallBackToIndex(RoutingContext context) {
        if (isClientRoute(context.normalizedPath())) {
            context.reroute("/");
        } else {
            context.next();
        }
    }

    static boolean isClientRoute(String path) {
        if (path.equals("/") || isUnder(path, "/api") || isUnder(path, "/q")) {
            return false;
        }
        String lastSegment = path.substring(path.lastIndexOf('/') + 1);
        return !lastSegment.contains(".");
    }

    private static boolean isUnder(String path, String prefix) {
        return path.equals(prefix) || path.startsWith(prefix + "/");
    }
}
