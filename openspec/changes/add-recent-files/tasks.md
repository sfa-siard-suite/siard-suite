# Tasks

## 1. Shared SQLite database

- [x] 1.1 Extract `AppDatabase` (`localwebapp/storage`) from `SqliteConnectionStore`: lazy connection, `siard.agent.db` override (renamed from `siard.connections.db`; update `application.properties`, `TempConnectionStoreProfile`, `ConnectionStoreBootTest`, `PackagedAgent`, `frontend/e2e/agent.ts` and the `ConnectionPaths` javadoc) / default path, user-only directory and file, startup initialisation, close, and a list of `CREATE TABLE IF NOT EXISTS` statements. Make `SqliteConnectionStore` use it (design D1). Verify that `./gradlew :siard-web:local:backend:test --tests '*connections*'` passes and `grep -rn 'siard.connections.db' siard-web` finds nothing.
- [x] 1.2 Add the `recent_files` table (design D2) and a test that a database holding only `saved_connections` gains the table and keeps its connections (scenario "Existing database without the recent-files table"). Verify with `./gradlew :siard-web:local:backend:test --tests '*AppDatabase*'`.

## 2. Recent-files store and API

- [x] 2.1 Add `RecentFileStore` / `SqliteRecentFileStore` (`localwebapp/recent`) with `record(Path)` (upsert, `Clock` time), `list()` (newest first, `fileName`/`folder` from the path) and `delete(id)`. Add `SqliteRecentFileStoreTest` covering upsert without duplicates, ordering via `MutableClock`, 12 entries without a limit, missing files still listed, and delete of a known and an unknown id. Verify the test passes.
- [x] 2.2 Add `RecentFilesResource` (`GET /api/recent-files`, `DELETE /api/recent-files/{id}` → 204/404) with OpenAPI annotations. Add `RecentFilesResourceTest` under `TempConnectionStoreProfile` covering the List and Remove scenarios, including 401 without or with an invalid session, the file left unchanged after removal, and 500 without a path when the store cannot be opened. Verify the test passes.
- [x] 2.3 Record successful opens in `ArchiveFilesResource` on both 201 paths; catch and log store failures without the archive path (design D4). Extend `ArchiveFilesResourceTest` with the "Record opened archives" scenarios: recorded, reopen plus non-normalised path without a duplicate, failed opens not recorded, store failure still 201, 401 not recorded. Verify that `./gradlew :siard-web:local:backend:test` passes.
- [x] 2.4 Regenerate the API description with `./gradlew :siard-web:local:backend:openApiUpdate`, then run `npm run gen:api` in `siard-web/local/frontend`. Verify that `./gradlew :siard-web:local:backend:openApiCheck` passes and `schema.d.ts` contains `/api/recent-files`.

## 3. Open page

- [x] 3.1 Add the `open.*` keys (design D7) to `frontend-shared/src/i18n/{de,fr,it,en}.json`. Verify that the shared i18n tests or key-parity checks pass with `npm test -w @siard-web/shared`.
- [x] 3.2 Add `OpenView` at `/open` (design D6): heading, "Choose file…", the recent list with file name, folder and localized time, the empty state, `LoadErrorAlert` for load errors and the session warning, row selection and the chooser through a shared `openArchiveAt`, and the failure messages from `openFailure`. Add `OpenView.test.tsx` covering the scenarios "Page shows chooser action and list", "Open from the list" (path only in the POST body), "Open from the chooser" (including cancel and focus), "Chooser without a session", "Listed file cannot be opened", "Empty state" and "Open page without a session". Verify that `npm test` in `siard-web/local/frontend` passes.
- [x] 3.3 Add "Remove from list" (trash icon, aria-label naming the file, no dialog) and its error handling. Add tests for the scenarios "Remove a row", "Remove fails" and "Remove without a session" to `OpenView.test.tsx`. Verify that `npm test` passes.
- [x] 3.4 Change the start page's Open to `navigate("/open")` and remove the open logic from `StartView`. Add tests for the modified "Open workflow entry point" scenarios ("Activation opens the chooser", "Cancel returns to the start page", "Open without a session", "Direct visit or reload") to `StartView.test.tsx`, keeping the native-button test. Verify that `npm test` passes.
- [x] 3.5 Visual Q&A: use the trash icon for "Remove from list" and add a footer with a "Home" button to `/open` (spec scenario "Home returns to the start page"). Add a test to `OpenView.test.tsx`. Verify that `npm test`, `npm run typecheck` and `npm run lint` pass in `siard-web/local/frontend`.

## 4. Test migration (needs approval)

- [x] 4.1 Ask the user to approve the test migration in the matrix in design.md ("Test migration"). Proceed only after their explicit OK.
- [x] 4.2 After approval, move the start-page Open tests and the `ArchiveInspectView.test.tsx` open helper and failed-open table to `/open` as the matrix lists, then remove the replaced `StartView.test.tsx` tests. Verify that `npm test`, `npm run typecheck` and `npm run lint` pass in `siard-web/local/frontend`.

## 5. Integration

- [x] 5.1 Add a Playwright test in `siard-web/local/frontend/e2e/` that opens a test archive via `/open`, returns to `/open`, sees it listed, reopens it from the list, removes it and checks the 360 px viewport has no horizontal overflow. Verify that `./gradlew :siard-web:local:e2eTest` passes.
- [x] 5.2 Run `./gradlew :siard-web:check` (module boundaries, backend tests, frontend checks) and verify that it passes.
- [ ] 5.3 User step: on Windows and on macOS, start the agent, open an archive, restart the agent and check that `/open` still lists it with a correct folder (`C:\…` on Windows) and that "Remove from list" leaves the file in place. The agent does not mark this done without the user's report.
  - Note (2026-11-30): not done in this change. No Windows or macOS machine is available; the Windows/macOS check is tracked by an existing separate issue/story.
