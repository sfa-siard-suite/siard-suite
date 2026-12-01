package ch.admin.bar.siardsuite.remotewebapp.web;

import ch.admin.bar.siardsuite.webcore.error.ProblemDetail;
import ch.admin.bar.siardsuite.webcore.web.FetchMetadata;
import io.vertx.core.http.Cookie;
import io.vertx.core.json.Json;
import io.vertx.ext.web.Router;
import io.vertx.ext.web.RoutingContext;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;

/**
 * Router-level handlers that run before static files, REST and {@code /q/*}: every response outside
 * {@code /q/*} to a request without a well-formed scope cookie issues one (design D1), and
 * {@code /api/*} requests from other pages are refused (design D2).
 */
@ApplicationScoped
public class RequestFilters {

    void register(@Observes Router router) {
        // not /q/*: health probes never keep a cookie, so each one would get a fresh scope
        router.routeWithRegex("^(?!/q/).*").order(Integer.MIN_VALUE).handler(this::issueScopeCookie);
        router.route("/api/*").order(Integer.MIN_VALUE + 1).handler(this::requireOwnPages);
    }

    // the request itself gets no scope: an API call without the cookie still answers 401
    private void issueScopeCookie(RoutingContext context) {
        Cookie cookie = context.request().getCookie(ScopeCookie.NAME);
        if (cookie == null || !ScopeCookie.isWellFormed(cookie.getValue())) {
            context.response().addCookie(ScopeCookie.issue());
        }
        context.next();
    }

    private void requireOwnPages(RoutingContext context) {
        if (FetchMetadata.isFromOwnPage(context.request().getHeader(FetchMetadata.SEC_FETCH_SITE))) {
            context.next();
            return;
        }
        ProblemDetail problem = ProblemDetail.of(403, null);
        context.response()
                .setStatusCode(problem.status())
                .putHeader("Content-Type", ProblemDetail.MEDIA_TYPE)
                .end(Json.encode(problem));
    }
}
