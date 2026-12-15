# Design

## Context

See proposal.md for the motivation and specs for the behaviour. Relevant current state:

- `backend-core` requires exactly one `ScopeResolver` bean (startup fails otherwise) and resolves it only on `/api/archives/**`. It applies no session or access control of its own (`web-module-boundaries`, "Shared error format").
- The local app's access control lives in `local/.../web/RequestFilters` (Vert.x router handlers: loopback Host, Fetch Metadata, session cookie). The Fetch Metadata rule is the only part that is not tied to the loopback model.
- Neither app sets security headers today.
- `verifyCoreBoundary` (`backend-core/build.gradle.kts`) and `CoreBoundaryTest` only know the local app. The ESLint rule in `frontend-shared` already forbids imports from `remote/` and `@siard-web/remote`.
- `SharedApiDescriptionTest` lives in the local backend's tests.

## Goals / Non-Goals

**Goals:**
- The remote app's security foundations (scope, request protection, headers) are final enough that the upload change adds only its own endpoints.
- No behaviour change in the local app; the backend code moved into `backend-core` (D2, D7) keeps its tests.

**Non-Goals:**
- Login, roles, OIDC (later: a different `ScopeResolver`).
- More than one instance; sticky sessions; shared state.
- Publishing the image or a deployment manifest (Helm, OpenShift templates). The platform is not decided yet.
- Native image.

## Decisions

### D1 Anonymous scope from the cookie value, no server-side session

The scope is the cookie value itself: 16 random bytes from `SecureRandom`, base64url without padding (22 chars). A well-formed value (exactly 22 chars of the base64url alphabet) is accepted as the scope; anything else counts as no cookie.

- A Vert.x route handler on every path except `/q/*` (order before static files and REST) sets the cookie when the request has no well-formed one. Health probes never keep a cookie, so on `/q/*` each probe would get a fresh scope. It does not give that request a scope: an API request without the cookie still answers `401` (spec), and the page load that precedes every API call in a browser already got the cookie.
- `RemoteScopeResolver` (the app's `ScopeResolver`) reads the well-formed cookie from the request and returns `ArchiveScope` for it, else empty (core answers `401`).
- Cookie name `__Host-siard_scope`: the `__Host-` prefix makes the browser refuse the cookie unless it is `Secure`, `Path=/` and has no `Domain`, so a sibling subdomain cannot plant or overwrite it. Browsers accept `Secure` cookies on `http://localhost`, so `quarkusDev` works without TLS; on the server TLS ends at a proxy in front of the app (README).
- `SameSite=Lax`, not `Strict`: a Strict cookie is withheld on a link from another site, so that page load would issue a new cookie and replace the scope of the user's open tabs. Lax additionally sends it only on top-level navigations from other sites; `/api/*` is guarded by the Fetch Metadata check (D2) either way.
- No `Max-Age`/`Expires`: the scope ends with the browser session. The archives of a scope are closed by the registry's idle timeout.

*Alternatives:* an HMAC-signed value (rejects values the server never issued) needs a secret shared by all instances and adds no protection against guessing 128 random bits; kept for when the scope carries more than an id. A server-side set of issued ids loses every session on restart and grows without bound. Quarkus' own session/OIDC machinery is the later login change.

### D2 Fetch Metadata check moves into `backend-core` as a predicate

Why a check is needed: the app and other intranet apps share one site, e.g. `siard.bar.admin.ch` and `wiki.bar.admin.ch` both belong to `admin.ch`. `SameSite` only withholds the cookie from requests of *another site*, so a page of the other app (for example through an XSS bug there) can send a request to our API and the browser attaches the user's scope cookie:

```
  tab 1: https://siard.bar.admin.ch   (our app, cookie set)
  tab 2: https://wiki.bar.admin.ch    runs
         fetch("https://siard.bar.admin.ch/api/archives/abc",
               { method: "DELETE", credentials: "include" })
         --> cookie is sent, without a check the archive is closed
```

Fetch Metadata are request headers the browser adds itself; page scripts cannot set or change them. `Sec-Fetch-Site` tells where the request comes from, relative to the target:

| Value | Meaning | Example |
|---|---|---|
| `same-origin` | our own page (same scheme, host, port) | our frontend calling `/api/...` |
| `same-site` | another host of the same site | `wiki.bar.admin.ch` calling us |
| `cross-site` | an unrelated site | `evil.example` calling us |
| `none` | started by the user, not by a page | typed URL, bookmark |

```
  our page  --DELETE, Sec-Fetch-Site: same-origin-->  passes
  wiki page --DELETE, Sec-Fetch-Site: same-site---->  403, nothing closed
```

The local app already uses this rule (`RequestFilters.requireOwnPages`), where the "sibling" is a server on another `127.0.0.1` port.


`backend-core` gets `FetchMetadata.isFromOwnPage(String secFetchSite)` (true for `null`, `same-origin`, `none`), moved from `RequestFilters.requireOwnPages` with its comment. The core does **not** register a filter: each app registers its own router handler on `/api/*` that calls the predicate and answers `403` with problem details. That keeps the core's rule "no session or access control of its own" true and leaves the local handler order (Host, Fetch Metadata, session) unchanged.

The remote app checks every `/api/*` request, not only state-changing ones as issue #246 says: same rule as local, and it also stops a sibling site from reading archive data through a credentialed `GET` (e.g. a cell download link).

*Alternatives:* an `Origin`/`Referer` comparison needs the externally visible origin, which behind a proxy depends on forwarded headers; a CSRF token (Quarkus `rest-csrf`) is built for forms and needs a frontend round trip. Every browser the app supports sends `Sec-Fetch-Site`; requests without it cannot be made by a browser page with the user's cookie.

### D3 Security headers through configuration

Set with `quarkus.http.header."<name>".value` in `application.properties`, which applies to every response including static files, `/q/*` and problem responses:

- `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Strict-Transport-Security: max-age=31536000`

`style-src 'unsafe-inline'`: MUI's emotion injects `<style>` elements at runtime; a nonce would need a per-request rendered `index.html`. Scripts stay `'self'` only, which is what blocks injected script. `img-src data:` is for inline SVGs/icons the theme may use; dropped if the build shows none. *Implemented:* dropped (`img-src 'self'`): the Playwright smoke test shows no CSP violation without it. HSTS is ignored by browsers over plain http, so it is harmless in dev. The verification at task time checks the built frontend under this CSP in a real browser (Playwright smoke test).

*Alternative:* a Vert.x handler adding the headers: more code, same effect. The local app does not get the headers in this change (no behaviour change there); a separate change can add them.

### D4 The remote app has its own start screen

The remote `StartView` is its own component in `remote/frontend`: the app title and one disabled button "Open SIARD archive" (`disabled`, so it is visible, announced as unavailable and testable), built with MUI and the shared theme. The button text is a new key in the shared i18n JSON for all four languages. Nothing of the local start page (layout, workflow buttons, hover images, CSS) is reused, and the local `StartView` stays unchanged.

Reason: the remote home screen will differ from the local one. Its next iteration shows the user's recently opened archives next to the open action, and a remote-specific design follows later. The local layout is not app-agnostic, so by the README rule it does not belong in `frontend-shared`; a shared layout can be extracted once two real designs exist.

*Alternatives:* moving the local start page layout into `frontend-shared` would bind the remote home screen to the local design; copying the local CSS would carry a design the remote app is meant to leave.

### D5 Remote module layout mirrors the local app

```
siard-web/remote/
  build.gradle.kts        check aggregation (backend, frontend)
  openapi.yaml            committed description (core paths only for now)
  README.md               run, build image, configuration, single-instance limit
  backend/                Quarkus; package ch.admin.bar.siardsuite.remotewebapp
    src/main/docker/Dockerfile.jvm
  frontend/               @siard-web/remote, Vite, resources jar
```

- Backend dependencies: `backend-core`, `quarkus-rest`, `-rest-jackson`, `-smallrye-health`, `-smallrye-openapi`, `-arc`, the Quarkus BOM (advisory) and the JAXB/activation `strictly()` pins (restructure R2). No `siard-cmd`, no drivers. Tests and launchers use `extra["siardApiJvmArgs"]`.
- `SpaFallback` stays per app (each registers its own router handler), but the rule for which paths are client routes is shared in the core (`ClientRoutes`); each app passes its own server paths (`/launch` is local).
- No `jpackage`/`runtime` plugin: the deliverable is the Quarkus fast-jar in a container.
- `quarkus.http.host=0.0.0.0`, `quarkus.http.port=8080`. `/q/openapi` and Swagger UI are off in prod; the OpenAPI description is still written at build time for `openApiCheck`. *Implemented:* Quarkus serves `/q/openapi` in prod by default, so `%prod.quarkus.smallrye-openapi.enabled=false` is set; Swagger UI is off by its default.
- *Implemented:* the Quarkus plugin is declared once with `apply false` in `siard-web/build.gradle.kts`: with three sibling projects applying it, its shared build service fails across their classloaders.
- *Implemented:* the "Setting through the environment" scenario runs as `environmentTest` (a `Test` task with `SIARD_ARCHIVES_MAX_PER_SCOPE=1`, tag `environment`), the "Invalid setting" one in `quarkusIntTest` against the packaged jar; both are part of `check`.
- `siard.archives.*` defaults are listed in `application.properties` like in the local app; Quarkus maps them to `SIARD_ARCHIVES_*` environment variables.

### D6 Container image

Quarkus' standard `Dockerfile.jvm` (base `registry.access.redhat.com/ubi9/openjdk-21-runtime`, non-root user 185, fast-jar layout), with `JAVA_OPTS_APPEND` carrying `siardApiJvmArgs`. Built after `quarkusBuild` with `docker build -f src/main/docker/Dockerfile.jvm`. *Implemented:* the base image's `run-java.sh` logs its `java … -jar /deployments/quarkus-run.jar` command and `running in /deployments` before the app starts. That is the image's fixed directory, not a host path, so "No server paths exposed" covers only the log the app writes; the start script is kept for its container-aware JVM memory and GC settings. Runs on OpenShift (arbitrary UID, group 0 permissions come with the base image) and on a VM with Docker or Podman.

*Alternative:* the `quarkus-container-image-jib` extension builds without Docker but adds a build dependency and plugin configuration; the Dockerfile keeps the platform decision open and is the Quarkus default. The build itself (Gradle) runs on Windows, macOS and Linux; the image is Linux only, which is fine for a server.

### D7 Boundary checks

- `verifyCoreBoundary`: the forbidden project prefix `:siard-web:local` becomes `:siard-web:local` and `:siard-web:remote`. A real project dependency of the core on `:siard-web:remote:backend` fails even earlier, as a Gradle task cycle whose message names that project (the remote backend depends on the core); the prefix still catches the cycle-free `:siard-web:remote:frontend`.
- `CoreBoundaryTest`: scans for both app packages.
- The remote backend gets its own `verifyRemoteBoundary` task with the same forbidden groups and jar names. The forbidden lists move into one place in `siard-web/build.gradle.kts` (`extra`) so the two checks cannot drift; the core and remote checks read them from there.
- The remote backend gets the `DriverManager.getDrivers()` test the core has.
- `SharedApiDescriptionTest` moves into `backend-core`'s `testFixtures` as an abstract test taking the two description paths; local and remote each have a one-line subclass. The local test's assertions stay identical (moved, not replaced).

  Coverage equivalence (local `SharedApiDescriptionTest` before → `SharedApiDescriptionTestBase.appDescriptionCarriesTheSharedApi` in `backend-core/src/testFixtures`):

  | Local assertion | Fixture assertion |
  |---|---|
  | `assertFalse(corePaths.isEmpty())`: the core describes a `/api/archives` path | same, unchanged |
  | `assertEquals(corePaths, sharedPaths(app))`: the same set of `/api/archives/**` paths | same, unchanged |
  | per core path: `assertEquals` of the path item in core and app | same, unchanged |
  | per schema referenced (transitively) by those paths: `assertEquals` of the schema in core and app | same, unchanged |

  Only the inputs change: the two paths and the app's Gradle path (for the `openApiUpdate` hint) come from the subclass's constructor instead of system properties read inside the test.

### D8 Tests that need a registered archive

The remote app has no way to register an archive yet. Its tests register through the `ArchiveRegistry` bean directly (`@QuarkusTest`, fixture from `siard.testfiles` like the local backend), with the scope taken from a cookie obtained by `GET /`. No test-only endpoint is shipped.

### D9 Dev mode with one command

A `justfile` recipe `web-remote-dev` (group "SIARD Suite Web Application", next to `web-dev`) starts the remote app in dev mode, following `web-dev`: `npm ci` if `siard-web/node_modules` is missing, `./gradlew :siard-web:remote:backend:quarkusDev` and the remote frontend's `npm run dev` each in their own process group, Ctrl+C stops both, and the browser opens once both answer.

```
just web-dev         local:  Quarkus 127.0.0.1:8080  <-- Vite :5173  (opens /launch?token=...)
just web-remote-dev  remote: Quarkus localhost:8081  <-- Vite :5174  (opens /)
```

- Own dev ports (`%dev.quarkus.http.port=8081`, Vite `5174` with its proxy to `8081`), so both apps can run at the same time. The production port stays `8080` (D5).
- The recipe opens `http://localhost:5174/`. There is no launch token. In dev mode Vite serves the start page, so the backend issues the scope cookie (D1) with the response to the first proxied `/api` request, not with the page load; a first `/api/archives/**` call therefore answers `401` and sets the cookie. Nothing calls the API yet; the opening-archives change must make the page load reach the backend in dev mode (e.g. a proxied request on startup), or the frontend must retry that first `401` once. The packaged app issues the cookie with the page load as specified. Chrome and Firefox store `Secure`/`__Host-` cookies on plain `http://localhost`; Safari may not, which `remote/README.md` notes.
- Like `web-dev`, the recipe is a bash script. All developers work on Linux; the requirement to run on Windows, macOS and Linux applies to the products, not to the dev tooling. If a developer on Windows joins, the recipes are reconsidered then.

*Alternative:* only documenting the two commands in the README: two terminals and manual cleanup, which `web-dev` was written to avoid.

## Risks / Trade-offs

- [Single instance; archives in memory] → stated in the README; a restart closes every open archive. Shared state is part of the upload/storage change.
- [A proxy that does not terminate TLS, or an http-only deployment] → the `__Host-`/`Secure` cookie is not stored and every `/api/archives` request answers `401`. README states TLS in front of the app as a requirement.
- [`style-src 'unsafe-inline'`] → injected CSS can still restyle the page; scripts cannot run. Revisit with a nonce if the app later renders `index.html` per request.
- [Fetch Metadata missing in very old browsers] → such requests pass the check, as in the local app; the federal client browsers are current Edge/Firefox.
- [Moving the Fetch Metadata check and `SharedApiDescriptionTest` touches the local app] → both moves keep the local tests unchanged and green; no requirement of the local specs changes.
- [Anonymous access on the internal network] → accepted for the MVP: anyone who can reach the server can use it, but each browser session sees only its own archives. Login comes with OIDC.
- [External LOBs on a server] (archive-browsing design) → not reachable yet because nothing can be uploaded; must be decided in the upload change before archives are served.

## Migration Plan

New app; nothing to migrate. Rollback is removing the module from `settings.gradle.kts`. The local app's moves (D2, D7) ship in the same change and are covered by its existing tests.

## Open Questions

- Target platform (OpenShift/Kubernetes or a VM) and who operates it. It decides manifests, the proxy and image publishing, none of which this change delivers.
