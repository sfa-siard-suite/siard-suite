# Tasks

## 1. Backend spike and test setup

- [x] 1.1 Add a backend test in `siard-web/local/backend` that creates an archive with `ArchiveImpl.create` on a temp file, fills its metadata (one schema, one table, two columns) without primary data, closes it and registers it with `ArchiveRegistry.register`; then reads schema and table through the registry. Verify: the test passes with `./gradlew :siard-web:local:backend:test`. If it fails, stop and ask before changing backend-core (design Risks).
- [x] 1.2 Add Testcontainers PostgreSQL (`libs.testcontainers.postgresql`, `libs.testcontainers.junit`) as test dependencies of the local backend and a Gradle task `databaseTest` for tests tagged `database`, excluded from `test` and from `:siard-web:check` (`integrationTest` is taken by the Quarkus source set run by `quarkusIntTest`). Verify: `./gradlew :siard-web:local:backend:databaseTest` runs (its own command, needs Docker) and `./gradlew :siard-web:local:backend:test` does not start a container.

## 2. Backend: preview job and API

- [x] 2.1 Add `localwebapp.preview`: request record (DBMS id, connection fields, password excluded from `toString`), validation through `DbmsRegistry`/`DbmsConnectionData` (400 problem details), and `DatabasePreviews` with the single `Preview`, state model and worker thread (design D1, D3). Verify: unit tests for "Malformed request" and that a second start closes the first (with a fake loader).
- [x] 2.2 Implement the load: connect, `MetaDataFromDb` into a temp archive, close, register with a release that closes the connection and deletes the file (D1, D2). Verify: integration test "Structure is browsable" against a PostgreSQL container with schema `public`, table `customer(id, name)`; "Idle preview is released" with a short registry idle timeout in the test profile.
- [x] 2.3 Add `POST /api/database-previews` (202 `previewId`), `GET /api/database-previews/{id}/events` (SSE, current state first, ends after a final event) and `DELETE /api/database-previews/{id}` (204/404), with OpenAPI annotations and the event schema (D4, D5). Verify: integration tests "Preview starts", "Progress until ready", "Late subscriber gets the final state", "Closing the stream keeps loading", "Unknown preview", "Cancel while loading", "Close a ready preview", "Delete twice", "A new preview replaces the earlier one".
- [x] 2.4 Classify failures (D6) and keep the password out of events, problems and logs (D7). Verify: integration tests "Wrong password", "Password never leaks on failure" (log capture), "Errors and logs disclose no password", "Agent's stored data holds no password"; unit tests "Unknown host" (`no-such-host.invalid`) and "Nothing listens on the port" (a free local port) without Docker.
- [x] 2.5 Session tests: "Start requires a session", "Stream requires a session", "Delete requires a session", "Preview archive requires a session", "Preview request without a session" in the existing session-filter test style. Verify: `./gradlew :siard-web:local:backend:test` passes.
- [x] 2.6 Regenerate the local OpenAPI description (`./gradlew :siard-web:local:backend:openApiUpdate` with `JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR`) and the frontend API types (`npm run gen:api` in `siard-web/local/frontend`). Verify: `:siard-web:local:backend:openApiCheck` passes and `npm run typecheck` in `siard-web` passes.

## 3. Frontend-shared: structure-only mode

- [x] 3.1 Add `structureOnly` to `ArchiveBrowser`; drop the rows column of the tables overview, the number of records on the table page and the "Records (n)" tree nodes and records route (D9). Verify: tests "Table page lists columns", "Tables overview without rows", "Normal mode unchanged", "Session lost in structure-only mode" in `ArchiveBrowser.test.tsx`; `keys.test.ts` and all existing browse-view tests pass unchanged.

## 4. Local frontend: Connect, loading and preview

- [x] 4.1 Add the "Preview" step to `archiveSteps.ts` and its title in de/fr/it/en; update `archiveSteps.test.ts` and the `ArchiveWizardLayout` tests per design "Changed test assertions". Verify: tests "First step active", "Second step active", "Preview step active", "Indicator does not depend on session data" pass.
- [x] 4.2 Change the details form's primary action to Connect: validate, save when named, then `POST /api/database-previews` with the password and navigate to `/archive/preview/{previewId}` with the values (without password) in router state; prefill from router state on return; show an error when the preview start fails (D8, D10). Update the existing tests per the matrix in design.md. Verify: tests "Save and connect", "Save an opened saved connection", "Connect without name does not save", "Taken name shown on the name field", "Validation blocks submit", "Password only in the preview request", "Refined form preserves credential protection", "Values kept on return from the preview", "Preview start fails"; `npm test` passes.
- [x] 4.3 Add the preview route: `EventSource` on the preview's stream, progress bar while loading, localized message per problem with Back, then `ArchiveBrowser` with `structureOnly`; Back and confirmed Cancel send `DELETE`; 404 shows "preview no longer available" with Back; 401 shows the session message. Verify: tests "Progress then preview", "Failure message and back", "Back cancels the load", "Loading page without a session", "Browse the structure", "No way forward yet", "Cancel closes the preview", "Closed preview", "Preview page without a session", "Preview step action bar".
- [x] 4.4 Extend `e2e/archive-wizard.spec.ts`: Connect label in the action bar, and the preview page at 360 px with a faked loading state ("Narrow loading page", "Narrow viewport"). Verify: `./gradlew :siard-web:local:e2eTest` passes (its own command).
- [x] 4.5 Run `npm run lint`, `npm run typecheck` and `npm test` in `siard-web`, and `./gradlew :siard-web:check`. Verify: all pass.

## 5. Documentation

- [x] 5.1 In `docs/sad/web-app-differences-from-desktop.md` add a section for the archive wizard with: "Only one database preview at a time" (D3), "The password is entered again after going back from the preview", "Connection errors name their cause" if the desktop differs; each with web app, desktop, reason, change and applies to. Check the desktop's Back behaviour by running it before writing the second entry. Verify: entries present with all fields.

## 6. Manual checks

- [x] 6.1 User step: start `just web-dev`, connect to a local PostgreSQL instance (e.g. `docker run -e POSTGRES_PASSWORD=… -p 5432:5432 postgres`), watch progress, browse schemas, tables and columns, try Back, Cancel, a wrong password, an unknown host and a closed port, and compare with the desktop app. The agent does not mark this done without the user's report.
- [x] 6.2 User step: on Windows and macOS, run the same preview once and check that the temporary `.siard` file is gone after Back (Windows file locking). The agent does not mark this done without the user's report. (Windows: checked by the user on 2026-12-14. macOS: deferred, no machine available; covered by an existing separate story.)

## Workflow follow-up

- Run `/openspec-verify-change`, then archive the change after review.
