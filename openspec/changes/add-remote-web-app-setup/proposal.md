# Proposal

## Why

The Swiss Federal Archives cannot install the local web app on their laptops, so they need a server-hosted app on their internal network (issue #246). This change sets up `siard-web/remote` so that it builds, runs as a container, is hardened, and shows a start screen. Opening and browsing an archive follows in its own change, built on this foundation.

## What Changes

- **New modules `siard-web/remote/backend`** (Quarkus, on `backend-core`) **and `siard-web/remote/frontend`** (React, served by the backend, using theme, i18n and API client from `frontend-shared`), wired into `./gradlew :siard-web:check` and the npm workspace.
- **Anonymous browser session**: without a login, each browser session gets its own archive scope through a random `__Host-` cookie (`Secure`, `HttpOnly`, `SameSite=Strict`, no expiry). It is the app's `ScopeResolver`, and OIDC replaces it later.
- **Request protection**: API requests sent from another intranet app's page in the same browser are refused (checked with the browser's `Sec-Fetch-Site` header), because the session cookie alone does not separate apps under the same domain. The check moves from the local app into `backend-core` as a reusable predicate, and both apps use it.
- **Security headers** on every response (CSP, `nosniff`, framing, referrer, HSTS).
- **Start screen**: the remote app's own start screen with the action "Open SIARD archive", disabled until opening archives is implemented. It uses only the shared theme and i18n, not the local start page's layout. Later it also lists the user's recently opened archives.
- **Deployment**: a JVM container image, health endpoints, configuration through environment variables, and `remote/README.md` for operators. One instance only, because open archives live in memory.
- **Dev mode with one command**: `just web-remote-dev` starts the remote backend and frontend in dev mode and opens the start screen, next to the local app's `just web-dev`.
- **Boundary checks extended**: the core must not depend on or reference the remote app, and the remote backend must not carry `siard-cmd`, `jdbc-*` modules or JDBC drivers.

Out of scope: uploading and browsing archives, the list of recently opened archives, authentication and authorization (OIDC), more than one instance, remote-specific design, a system info endpoint for the remote app, and any behaviour change in the local app.

## Capabilities

### New Capabilities

- `remote-web-app`: the server-hosted web app: anonymous session scope, request protection, security headers, health and container deployment, no server paths exposed, and its start screen.

### Modified Capabilities

- `web-module-boundaries`: adds the remote app to the boundary rules (the core carries no remote-app code; the remote backend carries no archiving or driver code).

## Impact

- **New code**: `siard-web/remote/{backend,frontend}`, `siard-web/remote/openapi.yaml`, `siard-web/remote/README.md`, `src/main/docker/Dockerfile.jvm`.
- **Shared code**: `backend-core` gets the Fetch Metadata predicate and a test fixture for the shared API description test. The local app switches to both without any behaviour change. `frontend-shared` gets only the new i18n text.
- **Build**: `settings.gradle.kts`, `siard-web/build.gradle.kts` (check aggregation), `siard-web/package.json` (workspace), `backend-core/build.gradle.kts` (`verifyCoreBoundary`).
- **CI**: the web job runs `:siard-web:check`, which now includes the remote modules. No image build or publishing in CI yet; the README documents the `docker build`.
- **Dev tooling**: `justfile` (new recipe `web-remote-dev`).
- **Docs**: `AGENTS.md` module table, `siard-web/README.md`.
- **Dependencies**: none new beyond Quarkus extensions already in use (REST, Jackson, SmallRye Health, SmallRye OpenAPI).
