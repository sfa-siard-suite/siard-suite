# Tasks

## 1. Shared backend pieces (local app unchanged)

- [x] 1.1 Add `FetchMetadata.isFromOwnPage(String)` to `backend-core` (D2), moving the rule and its comment from `RequestFilters.requireOwnPages`, and let the local handler call it; verify a core unit test covers `null`, `same-origin`, `none` (true) and `same-site`, `cross-site` (false), and that the local tests pass unchanged: `./gradlew :siard-web:backend-core:test :siard-web:local:backend:test`
- [x] 1.2 Add an abstract shared API description test to `backend-core`'s `testFixtures` taking the core and app description paths (D7), with the assertions of the local `SharedApiDescriptionTest`, and record in design.md D7 a coverage-equivalence matrix (each assertion of the local test -> the fixture assertion that replaces it); verify the matrix lists every assertion and `./gradlew :siard-web:backend-core:check` passes
- [x] 1.3 **Needs the user's explicit approval:** replace the local `SharedApiDescriptionTest` body with a subclass of the fixture; verify `./gradlew :siard-web:local:backend:check` passes and a probe (one `/api/archives/**` path edited in `siard-web/local/openapi.yaml`) fails it, then revert the probe

## 2. Remote module scaffolding

- [x] 2.1 Add `:siard-web:remote`, `:siard-web:remote:backend` and `:siard-web:remote:frontend` to `settings.gradle.kts`; add `siard-web/remote/build.gradle.kts` (`check` and `e2eTest` aggregation), the backend build file (dependencies, BOM, JAXB/activation pins and `siardApiJvmArgs` per D5, `openApiCheck`/`openApiUpdate`, `quarkusIntTest` in `check`, no `jpackage`/`runtime`) and the frontend build file plus `package.json` (`@siard-web/remote`) modelled on the local frontend; add `remote/frontend` to the workspaces in `siard-web/package.json` and `:siard-web:remote:check` to `:siard-web:check`; verify `./gradlew :siard-web:remote:frontend:frontendBuild :siard-web:remote:backend:quarkusBuild` succeeds
- [x] 2.2 Add the backend's `application.properties` (`0.0.0.0:8080`, `%dev` port 8081, test port 0, OpenAPI store directory and info, `siard.archives.*` defaults as in the local app); verify the file lists every `siard.archives.*` key of the core's README table

## 3. Boundary checks

- [x] 3.1 Move the forbidden groups and jar names of `verifyCoreBoundary` into `siard-web/build.gradle.kts` (`extra`) and read them from there; forbid `:siard-web:remote*` projects in the core; extend `CoreBoundaryTest` to the package `ch.admin.bar.siardsuite.remotewebapp`; verify `./gradlew :siard-web:backend-core:check` passes and a probe dependency of the core on `:siard-web:remote:backend` fails it naming that project, then revert the probe
- [x] 3.2 Add `verifyRemoteBoundary` to the remote backend's `check`, reading the same lists, and a remote test asserting `DriverManager.getDrivers()` is empty; verify the "Remote backend carries no archiving or driver code" scenarios: the check passes, and a probe dependency on `siard-cmd` and one on the PostgreSQL driver each fail `./gradlew :siard-web:remote:check` naming the dependency, then revert the probes
- [x] 3.3 Update the Checks section of `siard-web/README.md` (core boundary incl. remote, `verifyRemoteBoundary`, the shared API description fixture); verify each listed check exists under the named task or test

## 4. Anonymous session scope

- [x] 4.1 Add the cookie-issuing router handler and `RemoteScopeResolver` (D1); verify `ScopeCookieTest` covers every scenario of "Anonymous session scope", registering archives through `ArchiveRegistry` as in D8 (attributes of `Set-Cookie`, 16 decoded bytes, kept cookie, two different values, empty/short/invalid-character cookies replaced, 401 without or with a malformed cookie, 404 for another scope's id): `./gradlew :siard-web:remote:backend:test --tests '*ScopeCookieTest'`

## 5. Request protection, headers, no paths

- [x] 5.1 Register the remote `/api/*` handler that refuses requests failing `FetchMetadata.isFromOwnPage` with `403` problem details (D2); verify `FetchMetadataTest` covers the "Requests from other pages are refused" scenarios (204 for `same-origin`, 404 not 403 without the header, 403 for `same-site` and `cross-site` with the archive still open afterwards)
- [x] 5.2 Set the security headers in `application.properties` (D3); verify `SecurityHeadersTest` asserts every header and value of the "Security headers" requirement on `GET /`, on the 404 of `/api/does-not-exist` and on the 401 and 403 answered by router handlers
- [x] 5.3 Verify `NoServerPathsTest` covers "Error responses contain no path" and "Refused requests contain no path" (bodies checked against `user.dir`, `java.io.tmpdir`, `user.home`; 401/403 bodies carry no `detail`), fixing any response that fails

## 6. Frontend and start screen

- [x] 6.1 Set up the remote frontend (Vite on port 5174 proxying `/api` and `/q` to 8081, `main.tsx` with the shared theme and i18n, `App.tsx` with a router) and copy `SpaFallback` into the remote backend without the `/launch` exclusion (D5); verify a `SpaFallback` unit test and a `@QuarkusTest` for "Unknown asset and reload of a client route" (404 for `/no-such-asset.js`, 200 with the start page's HTML for `/some/client/route`)
- [x] 6.2 Add the remote `StartView` (D4) and the i18n key for "Open SIARD archive" in de, fr, it, en (`frontend-shared/src/i18n`); verify `StartView.test.tsx` covers "Start screen is shown" (German label, button disabled) and the i18n key-parity test passes: `npm test` in `siard-web`
- [x] 6.3 Add a Playwright smoke test and `e2eTest` task for the remote app against the packaged backend: open `/`, the start screen shows the disabled button, the browser holds `__Host-siard_scope`, and the console has no CSP violation (D3; drop `img-src data:` if nothing needs it); verify `./gradlew :siard-web:remote:e2eTest` passes
- [x] 6.4 Add a step running `./gradlew :siard-web:remote:e2eTest` to the `local-web-app` job in `.github/workflows/ci.yml` (with its report upload, and the step name covering the remote app); verify the workflow file parses (`actionlint` if installed, else review)

## 7. Health, production profile, container

- [x] 7.1 Add `quarkusIntTest` tests against the packaged app for "Health and management endpoints" and "Startup log contains no path" (`/q/health/live` and `/ready` 200 `UP` without cookie, `/q/openapi`, `/q/swagger-ui`, `/q/dev-ui` 404, health body without paths or version numbers, startup log without `user.dir`, `java.io.tmpdir`, `user.home`); verify `./gradlew :siard-web:remote:backend:quarkusIntTest`
- [x] 7.2 Verify the environment scenarios of "Container deployment" without Docker: a test task running with `SIARD_ARCHIVES_MAX_PER_SCOPE=1` asserts the second registration in one scope is refused with 429, and a test that starts the packaged jar with `SIARD_ARCHIVES_IDLE_TIMEOUT=abc` asserts a non-zero exit and output naming `siard.archives.idle-timeout`; both run in `./gradlew :siard-web:remote:check`
- [x] 7.3 Add `src/main/docker/Dockerfile.jvm` (D6, `JAVA_OPTS_APPEND` with `siardApiJvmArgs`) and `siard-web/remote/README.md` sections for building and running the image, all settings (`siard.archives.*` and their environment variable names), TLS in front of the app as a requirement, and the single-instance limit; verify the README's build command matches the Dockerfile path and every setting in `application.properties` is listed
- [x] 7.4 **User step (needs Docker):** run `./gradlew :siard-web:remote:backend:quarkusBuild`, then `docker build -f siard-web/remote/backend/src/main/docker/Dockerfile.jvm -t siard-web-remote siard-web/remote/backend` and `docker run --rm -p 8080:8080 siard-web-remote`; check that `curl -s localhost:8080/q/health/ready` reports `UP` within 60 s, `curl -sI localhost:8080/` shows 200 `text/html`, `docker exec <container> id -u` is not 0, and `docker run --rm -e SIARD_ARCHIVES_IDLE_TIMEOUT=abc siard-web-remote` exits non-zero naming `siard.archives.idle-timeout`. Not marked done without the user's report.

## 8. Dev mode

- [x] 8.1 Add the `web-remote-dev` recipe to the `justfile` (D9) and a dev section in `siard-web/remote/README.md` (command, ports 8081/5174, Safari note); verify `just --list` shows it in the "SIARD Suite Web Application" group
- [x] 8.2 **User step (Linux):** run `just web-remote-dev`; check that the browser opens `http://localhost:5174/` with the start screen, that `just web-dev` can run at the same time, and that Ctrl+C stops both remote servers (no process left on 8081/5174). Not marked done without the user's report.

## 9. Integration

- [x] 9.1 Update `AGENTS.md` (module table: `siard-web/remote`) and the structure table of `siard-web/README.md`; run `./gradlew :siard-web:check` and verify it passes (boundary checks, lint, tests, `openApiCheck` of all web modules)
- [x] 9.2 **User step (CI):** push the branch and check that the `local-web-app` job of `ci.yml` passes on every OS in its matrix, including the remote app's checks and e2e test. Not marked done without the user's report.
