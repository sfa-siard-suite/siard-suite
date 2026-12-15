package ch.admin.bar.siardsuite.remotewebapp.web;

import ch.admin.bar.siardsuite.webcore.archive.ArchiveScope;
import ch.admin.bar.siardsuite.webcore.archive.ScopeResolver;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.core.Cookie;

import java.util.Optional;

/**
 * The scope of an archive request is the value of its well-formed scope cookie (design D1); without
 * one the core answers 401. OIDC replaces this resolver later.
 */
@ApplicationScoped
public class RemoteScopeResolver implements ScopeResolver {

    @Override
    public Optional<ArchiveScope> resolve(ContainerRequestContext request) {
        Cookie cookie = request.getCookies().get(ScopeCookie.NAME);
        return cookie != null && ScopeCookie.isWellFormed(cookie.getValue())
                ? Optional.of(new ArchiveScope(cookie.getValue()))
                : Optional.empty();
    }
}
