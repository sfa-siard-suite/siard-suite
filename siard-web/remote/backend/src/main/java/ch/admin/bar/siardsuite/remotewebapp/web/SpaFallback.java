package ch.admin.bar.siardsuite.remotewebapp.web;

import ch.admin.bar.siardsuite.webcore.web.ClientRoutes;
import io.vertx.ext.web.Router;
import io.vertx.ext.web.RoutingContext;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;

/**
 * Serves {@code index.html} for client-side routes, so a reload or deep link works (remote web
 * app design D5). It runs after the request filters but before static files and REST, which
 * answers every unmatched path with a 404 itself (a problem response under {@code /api/}).
 * {@link ClientRoutes} decides which paths are client routes.
 */
@ApplicationScoped
public class SpaFallback {

    void register(@Observes Router router) {
        router.get().order(Integer.MIN_VALUE + 2).handler(this::fallBackToIndex);
    }

    private void fallBackToIndex(RoutingContext context) {
        if (ClientRoutes.isClientRoute(context.normalizedPath())) {
            context.reroute("/");
        } else {
            context.next();
        }
    }
}
