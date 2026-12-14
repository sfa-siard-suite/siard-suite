# Design

## Context

See proposal.md - Why. Current state that shapes the approach:

- Desktop reference: `ArchiveLoadingPreviewPresenter` runs `DatabaseLoadService` with `loadOnlyMetadata(true)`: JDBC connection (cached by `DatabaseConnectionFactory`), a temporary `.siard` (`ArchiveHandler.createTempFile`), `MetaDataFromDb.download(viewsAsTables=false, false, schema, progress)`. `PreviewArchiveBrowser` shows it with `new SiardArchive("", archive, true)`, which hides the rows node (`TreeBuilder.java:413`). The download step (`DOWNLOAD_DB`) receives `UserDefinedMetadata` and the connection data, not the preview archive: the desktop loads the metadata again for the real archive.
- `ArchiveRegistry.register(scope, Path, onRelease)` (backend-core) opens a file read-only and calls `onRelease` exactly once on `DELETE /api/archives/{id}`, idle eviction (30 min) and shutdown.
- The local backend already depends on `siard-cmd` and the PostgreSQL, MySQL and MS SQL drivers, and derives JDBC URLs with `DbmsConnectionData` / `Dbms.jdbcConnectionStringEncoder()`.
- `/api/events` (`EventStreams`) is a broadcast presence channel; `Presence` starts the agent's exit timer when no such stream is open.
- Requests are authenticated by the session cookie and `Sec-Fetch-Site` (`RequestFilters`); `EventSource` sends both on same-origin requests.
- The details form's primary action is "Save" and returns to `/archive` (`ConnectionDetailsView.tsx`); the password never leaves the page.
- The shared table page (`TableViews.tsx`) shows the table's number of records, description and columns grid; its records have their own page below a "Records (n)" tree node.

## Goals / Non-Goals

**Goals:**
- One backend job per preview that owns the JDBC connection and the temporary file and frees both on every exit path.
- Reuse the archive registry and the shared browse views unchanged except for a structure-only flag.

**Non-Goals:**
- Reusing the preview archive for the download step (the desktop does not either).
- Several concurrent previews per agent, schema filter, "views as tables", file-based DBMS.

## Decisions

### D1 Preview job in the local backend
A `DatabasePreviews` bean (local backend, package `localwebapp.preview`) holds at most one `Preview`: id, state (`loading` with percent, `ready` with archiveId, `failed` with problem, `cancelled`), and, while loading, the `Connection` (the loader owns the temp file until the archive is registered). Each job runs on its own virtual thread (not the Vert.x event loop), so a cancelled job that is still finishing does not delay the next preview: `DriverManager.getConnection(url, user, password)`, `ArchiveImpl.create(tmp)`, `MetaDataFromDb.newInstance(conn.getMetaData(), archive.getMetaData()).download(false, false, progress)`, set `dbName`, `archive.close()`, then `registry.register(scope, tmp, release)`. The password arrives as a JSON string, is passed only to `getConnection` and is not kept in `Preview`.
Why local backend: backend-core must not depend on JDBC drivers or `siard-cmd` (module boundaries). Alternative "a generic job framework" rejected: one job type only.

### D2 Temp archive closed and re-registered read-only
The job closes the written archive and registers the file, so browsing goes through the unchanged registry and `ArchiveResource`. `release` closes the connection and deletes the temp file; it runs on `DELETE /api/archives/{id}`, idle eviction and shutdown. Alternative: register the open in-memory `Archive` — needs a new registry API in backend-core; rejected. Risk: a closed metadata-only archive may not reopen; first task is a test that proves it (see Risks).

### D3 One preview per agent
`POST` closes an earlier preview (as `DELETE`) before starting. The wizard has one preview, Back always deletes, and this keeps the per-scope limit of 5 open archives from filling with abandoned previews. Trade-off: a second browser window starting a preview closes the first window's preview; that window shows "preview no longer available" (spec "Closed preview").

### D4 Own SSE stream per preview
`GET /api/database-previews/{id}/events` (`SseEventSink`), separate from `/api/events`, so `Presence` and the broadcast are untouched. On subscribe the resource sends the current state, registers the sink with the preview, and ends the stream after a final event. Progress events are throttled to whole-percent changes. Closing the sink only unregisters it. Alternatives: polling (user chose a stream); broadcasting on `/api/events` (couples progress to presence and every window). Event payload: one event name `state`, JSON `{"state":"loading","percent":40}`, `{"state":"ready","archiveId":"…"}`, `{"state":"failed","problem":"wrong-credentials"}`, `{"state":"cancelled"}`; described in OpenAPI as a schema so `openapi-typescript` types it.

### D5 Cancel
`DELETE` while loading sets state `cancelled` and calls `Connection.close()`; the job sees the cancel through `Progress.cancelRequested()` or the failing next query, and the loader deletes the temp file when it fails. The job is not interrupted. Trade-off: a driver may wait in `close()` until a running metadata query ends, so a cancel during a long query can take that long; accepted for the preview, which runs metadata queries only; switch to `Connection.abort(executor)` if a slow cancel shows up. When ready it calls `registry.close(scope, archiveId)`, whose release does the rest. `Preview` implements siard-utilities' `Progress`, so `MetaDataFromDb.download` sees `cancelRequested()`; closing the connection also stops a query that is running. A failure after a cancel is not reported, because the state already says cancelled.

### D6 Error classification
On a failed connect or load, walk the cause chain: `UnknownHostException` → `unknown-host`; `ConnectException`/`NoRouteToHostException`/`SocketTimeoutException` or SQLState class `08` → `unreachable`; SQLState `28000`/`28P01` (PostgreSQL), MySQL error 1045 and MS SQL error 18456 → `wrong-credentials`; else `other`. Logged at WARN with the exception class and SQLState only; the message is not logged because drivers may echo connection properties. Oracle and DB2 are covered by the general rules; their specific codes (ORA-01017, SQLCODE -30082) are added if their driver tests show otherwise.

### D7 Password transport
The password is sent once in the `POST` body over the loopback connection, which carries the session cookie already. It is excluded from `toString` of the request record, never put in `Preview`, never in problem details. The frontend keeps it only in the form state; the values carried back to the form via router state exclude it.

The password is a required field, as in the desktop form (`ServerBasedDbmsConnectionPropertiesForm`, `IS_NOT_EMPTY_STRING_VALIDATOR`): the catalog marks it required, so the form blocks Connect, and `POST /api/database-previews` answers 400 for an empty one. Without this, PostgreSQL's driver reports a missing password as a connection error (SQLState `08004`), which D6 shows as `unreachable`.

### D8 Routes and form round trip
One route `/archive/preview/:previewId` shows the loading page until `ready`, then the shared `ArchiveBrowser` with `structureOnly` mounted at that route (archiveId from the `ready` event; after a reload the first event repeats it). Connect navigates there with router state `{dbmsId, connectionId?, values-without-password, name}`; Back sends `DELETE` and navigates to `/archive/connection?…` with that state, which the form uses as initial values. Alternative separate `/archive/loading` route: rejected, an extra step with no own title in the desktop either.

### D9 Structure-only mode in frontend-shared
`ArchiveBrowser` takes `structureOnly?: boolean`. The tables overview drops the `rows` column; `TableView` leaves out the number of records, the structure tree leaves out the "Records (n)" nodes (the preview counts each table's rows but holds none) and the records route is not mounted, so no rows are queried. No API change.

### D10 Action bar
The details form's `usePrimaryAction` label becomes "Connect" (new text `connections.connect` in de/fr/it/en). The preview route sets no primary action; Back and Cancel come from `ArchiveWizardLayout` as on the other steps, Cancel's confirm also sends `DELETE`.

### Changed test assertions
Coverage-equivalence matrix for existing tests whose assertions change (search of `src/**/*.test.tsx`, `e2e/`, backend tests for the Save label, return to `/archive` and the password rule):

| Existing assertion | Replacement |
|---|---|
| `ConnectionDetailsView.test.tsx` "the details action bar shows Back, Cancel and Save and no Next" — button `connections.save` | same test, button `connections.connect` |
| "save sends the fields without the password and returns to /archive" — body without password, route `/archive` | "connect saves the fields without the password and opens the preview" — save body without password, then preview POST with password, route `/archive/preview/{id}` |
| "submit without a name does not save and returns to /archive" | "connect without a name does not save and opens the preview" — no `POST /api/connections`, route `/archive/preview/{id}` |
| "Save is disabled while pending and clears when returning to the picker" | "Connect is disabled while pending" — disabled during save and preview start |
| "the form submit path still validates and saves without the visible button" | unchanged assertions, then expects the preview request |
| "saving an opened saved connection updates it instead of creating a copy" — PUT, no POST, route `/archive` | same, route `/archive/preview/{id}` |
| "validation blocks submit with inline messages and no request", "a taken name …", "a failed save …" — button `connections.save` | same assertions, button `connections.connect`; also no preview request |
| `ArchiveWizardLayout.test.tsx` line 144 — no `connections.save` button outside the details step | same with `connections.connect` |
| `e2e/archive-wizard.spec.ts` line 33 — `connections.save` visible in the action bar | `connections.connect` visible |
| `archiveSteps.test.ts` — two steps | three steps, Preview resolves for `/archive/preview/x` |

No test is removed; the label-only changes and route expectations are edited in place.

### D11 Testcontainers version
The local backend pins Testcontainers to the catalog version (1.x, as `siard-cmd`) with `strictly`, like its JDBC drivers, because the Quarkus BOM would align it to 2.x; one Testcontainers version in the repo.

### Structural choices made during apply
- `ConnectionFields` (local backend, `database`) holds the form's field checks; `ConnectionsResource` and `PreviewRequest` both use it, so saving and previewing answer the same 400 for the same input.
- The local backend depends on `siard-utilities` directly, because the preview implements its `Progress` interface; it came only at runtime through `siard-cmd` before.
- `JdbcPreviewLoader` separates the JDBC and `MetaDataFromDb` part from the preview's lifecycle (`DatabasePreviews`), so the lifecycle is tested with a fake loader (a subclass installed with `QuarkusMock`) and without Docker. The loader ends the metadata transaction (rollback) before it returns the open connection, so the row counts hold no table locks while the preview stays open.
- `MetaDataFromDb` needs the `ProgramInfo` singleton for the archive's producer; the desktop sets it at startup and siard-cmd's `ProgramInfoInit` is package-private, so `JdbcPreviewLoader` sets it once with the agent's version (`quarkus.application.version`). A failed download keeps its own exception; the validation error of closing the half-filled archive is attached as suppressed.
- The `state` event's JSON comes from Jackson type info on `PreviewState` (property `state`), with an OpenAPI discriminator like `AgentEvent`, so the frontend gets a typed union.
- The unknown-host and closed-port scenarios run with the real loader in `PreviewFailuresTest` (no Docker); only "Wrong password" needs the PostgreSQL container.
- The wizard layout takes a step's own Back and pre-Cancel action through `useStepExit` (next to `usePrimaryAction`); it registers in a layout effect, because a passive effect left a window after the page was painted in which Back took the default route without closing the preview.
- After Connect saved a new profile, the router state carries its id, so Back returns to `?connection=<id>` and Connect again updates that profile instead of failing with a taken name.
- `EventSource` does not expose the status of a refused stream; the loading page then asks `GET /api/system/info` and shows the session message on 401, otherwise "preview no longer available".

## Risks / Trade-offs

- [A closed metadata-only archive may not reopen with `openReadOnly`] → task 1.1 is a backend test that creates, closes and registers one before anything else is built; fallback is a registry overload taking an open `Archive` (backend-core change, ask first).
- [`MetaDataFromDb` progress may come in few large steps] → the bar may jump; acceptable, the stream still ends with `ready`.
- [An open DB connection held up to 30 min idle] → accepted with decision (a); released on Back, Cancel, a new preview, idle and shutdown.
- [Driver-specific error codes] → D6 general rules plus PostgreSQL tested; other DBMS noted as follow-up if misclassified.
- [`SseEventSink` closed by the server mid-handshake] → tested by "Late subscriber gets the final state".
- [Testcontainers in the local backend needs Docker] → the PostgreSQL tests run in the separate Gradle task `databaseTest` (tag `database`), like `siard-cmd`'s integration tests, not in `:siard-web:check`.
- Platforms: temp file via `Files.createTempFile` (platform temp dir), no OS-specific code; Windows cannot delete a file still open, so `release` closes the archive (registry does) before deleting.
- The preview step uses the whole window width, like `/archives/*`, so the archive browser has room for its tree and grids; the form steps keep the 960 px content width (`ArchiveWizardLayout` checks the active step). Only the archive browser widens the page: it calls `useWideContent`, which lifts `App`'s `lg` cap while it is shown. The loading bar and messages keep the other steps' frame (stepper and action bar within `lg`) and the forms' centered 960 px width (`FORM_MAX_WIDTH`).

## Open Questions

- Should `unreachable` distinguish "connection refused" from "timed out"? Can be refined later without changing the API (same problem value).
