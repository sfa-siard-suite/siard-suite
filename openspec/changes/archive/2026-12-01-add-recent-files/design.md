# Design

## Context

- Saved connections live in `siard-suite.db`, opened by `SqliteConnectionStore` (`localwebapp/connections`). That class owns the single lazily opened JDBC connection, creates directory, file and schema on first use, and restricts them to the current user (`ConnectionPaths`). `siard.connections.db` overrides the file, and the tests use it through `TempConnectionStoreProfile`.
- `ArchiveFilesResource.open` parses and normalises the path (`FilePaths.parse`), checks it, and either reuses an already open archive for the same file or registers it. Both outcomes answer 201.
- `StartView` currently runs the whole open flow: the chooser (`useFileChooser`), `POST /api/archive-files`, error mapping (`openFailure`) and navigation.
- `ArchiveView` (`/archive`) is the visual model: `List` > `ListItem` with a `secondaryAction` `IconButton` > `ListItemButton` > `ListItemText`, an empty-state `Typography` and `LoadErrorAlert` for load errors.
- Frontend API types come from the committed `siard-web/local/openapi.yaml`. `./gradlew :siard-web:local:backend:openApiUpdate` regenerates it and `openApiCheck` verifies it, then `npm run gen:api` updates `schema.d.ts`.

## Goals / Non-Goals

**Goals:**
- One SQLite file and one JDBC connection for both stores.
- Rename the path override `siard.connections.db` to `siard.agent.db`, because the file no longer holds only connections.
- Recording runs on the agent, inside the open request, so every way of opening is covered.

**Non-Goals:**
- Renaming or moving the database file (`siard-suite-web/siard-suite.db`). The name is already generic.
- Accepting the old property name. The app has no users yet, so there is nothing to migrate.
- Checking file existence when listing. `Places` shows that filesystem calls can block on network drives.
- Changing where Close navigates to (stays `/`).

## Decisions

1. **Share the connection through a new `AppDatabase` bean** (`localwebapp/storage`). It takes over `connection()`, `close`, the startup initialisation and the path resolution (`siard.agent.db` override, else the default path) from `SqliteConnectionStore`. It runs a list of `CREATE TABLE IF NOT EXISTS` statements, so an existing file just gains the new table. Both stores call it and synchronise on it, so the single-connection, single-writer model holds.
   - Alternative: a second store class that opens its own connection to the same file. Rejected because two connections can hit `SQLITE_BUSY` on concurrent writes, and directory/permission handling would be duplicated.
   - Alternative: one store class for both tables. Rejected because it mixes two unrelated APIs.
   - `ConnectionPaths` stays where it is; only its caller moves.
   - The override becomes `siard.agent.db`, next to the agent's other `siard.agent.*` settings. It names the local agent's own database, not one shared with other web apps.

2. **Table** `recent_files (id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT NOT NULL UNIQUE, opened_at TEXT NOT NULL)`. Recording is `INSERT … ON CONFLICT(path) DO UPDATE SET opened_at = excluded.opened_at`, so the id stays stable on reopen. Listing is `ORDER BY opened_at DESC, id DESC`, with the id as a tie-breaker for equal timestamps in tests. `opened_at` comes from the injected `Clock` (`MutableClock` in tests).

3. **`fileName` and `folder` are computed on the agent** from `Path.getFileName()` and `getParent()`. Only the agent knows the OS separator, so the frontend doesn't split Windows and POSIX paths itself.

4. **Recording in `ArchiveFilesResource`** is done right before both `created(...)` returns, with the path from `FilePaths.parse` (already absolute and normalised). A `RecentFileStoreException` is caught and logged at WARN without the path, so the open still answers 201.
   - Case-insensitive file systems (Windows, default macOS) and symlinks can still produce two entries for one file. This is accepted, because `toRealPath()` would add filesystem calls and change the path the user sees.

5. **`RecentFilesResource`** (`localwebapp/recent`, `/api/recent-files`) has `GET` and `DELETE /{id}`, built like `ConnectionsResource`. Session handling is unchanged: the existing filter covers all `/api/*` paths. Store failures are left to backend-core's `ErrorResponseMapper`, which logs them and answers a generic 500 problem without details, as for connection store errors.

6. **Frontend `OpenView` at `/open`**, routed under `ConnectedLayout` next to `archive`.
   - While `openArchiveAt` waits for its POST, "Choose file…" and the rows are disabled, so a second click cannot open the archive twice.
   - The open flow (`openArchive`, `openFailure`) moves out of `StartView`. The shared helper `openArchiveAt(path)` POSTs the path and navigates, and both the chooser and row selection use it.
   - The list uses `$api.useQuery("get", "/api/recent-files")` and `useMutation("delete", …)`; a successful delete invalidates the query.
   - The remove icon is the connections list's trash icon (`Delete`), with `aria-label` "Remove {{name}} from list"; the label tells it apart from deleting a connection.
   - A footer like the archive wizard's (`role="group"`, at the bottom of the page) holds a "Home" button that navigates to `/`, as in the JavaFX app.
   - The timestamp is formatted with `Intl.DateTimeFormat(i18n.language, { dateStyle: "short", timeStyle: "short" })`.
   - `StartView`'s Open calls `navigate("/open")`, like Archive.

7. **i18n**: a new `open.*` namespace (title, chooseFile, recent, empty, loadError, remove, removeError, home; home uses the JavaFX app's `button.home` texts) in all four files. The `inspect.*` error keys are reused unchanged.

## Test migration (coverage equivalence)

Tests that currently start the open flow from the start page move to `/open`. Each existing assertion keeps an equivalent:

| Existing test (file) | Replacement |
|---|---|
| `StartView.test.tsx` "Open opens the chooser in open mode offering .siard files" | `OpenView.test.tsx` "Choose file opens the chooser in open mode offering .siard files" (same listing-request assertions) |
| `StartView.test.tsx` "Open is a native button, so Enter and Space activate it like a click" | stays in `StartView.test.tsx`, plus a new test that activating Open navigates to `/open` (pointer and keyboard) |
| `StartView.test.tsx` "cancelling the chooser stays on the start page and returns focus to Open" | `OpenView.test.tsx` "cancelling the chooser stays on /open and returns focus to Choose file" (no `POST`, focus, route) |
| `StartView.test.tsx` "Open without a session shows the chooser's error and no entries" | `OpenView.test.tsx` "without a session the open page shows the session warning" plus the same chooser test started from `/open` (no entries, no token in URL/body) |
| `ArchiveInspectView.test.tsx` helper "Opens the archive through the start page" | same helper starting at `/open` via "Choose file…"; the four inspect tests keep their assertions |
| `ArchiveInspectView.test.tsx` failed-open table (422/429/other: message shown, start page still shown, no dialog) | same table; asserts the `/open` heading instead of the `SIARD` region |
| `e2e/start-feedback.spec.ts` Open activation (click, Enter, Space: chooser dialog appears, Escape closes it, route stays `/`) | same activations; each navigates to `/open` with no dialog and only `GET /api/recent-files`, then Back returns to `/` (found when e2e ran after 4.2) |

## Risks / Trade-offs

- [Refactoring `SqliteConnectionStore` could break saved connections] → `SqliteConnectionStoreTest`, `ConnectionStoreBootTest` and `ConnectionsResourceTest` run unchanged, and a new test opens a database that holds only `saved_connections`.
- [The unlimited list grows with every distinct file] → rows are newest first and removal takes one click; a "clear list" action can follow if users ask for it.
- [Paths in the list response] → the API is session-protected and local-only, the same exposure as the existing file-chooser listing. Paths never appear in URLs or logs.

## Migration Plan

None needed. `CREATE TABLE IF NOT EXISTS` adds the table to existing databases. A rollback leaves an unused table, which the older version ignores.

## Implementation notes

- `AppDatabase` is a `@Singleton` (no client proxy), so `synchronized (database)` in both stores locks the same object.
- `AppDatabase.connection()` throws `SQLException`; each store wraps it in its own exception, so `ArchiveFilesResource` only has to catch `RecentFileStoreException`.
- The "Store cannot be opened" test is its own class, `RecentFilesStoreUnavailableTest`, because a Quarkus test profile applies to a whole class.
- The "store failure still 201" test replaces the store with `QuarkusMock`, using a subclass of `SqliteRecentFileStore` because QuarkusMock requires the bean class.
- The 360 px overflow check of "Page shows chooser action and list" runs only in the Playwright test, because jsdom has no layout.
