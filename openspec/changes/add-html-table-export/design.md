# Design

## Context

See proposal.md - Why. Current state:

- `siard-api` `ch.admin.bar.siard2.api.export.HtmlExport` builds a table's whole page in a `StringBuilder`, parses it with Jsoup and writes it. Values, names and descriptions are inserted raw (`HtmlTemplate`). `LobFileHandler` copies internal LOBs to `new File(lobFolder, value.getFilename())`, writes text LOBs with `FileWriter` (platform encoding) and links external LOBs as absolute `file:` URLs. Entry point: `Table.exportAsHtml(OutputStream, File)`.
- An internal LOB's file name is its path in the archive, for example `content/schema0/table0/lob2/record0.txt`; the table's folder in the archive is `content/<MetaSchema.getFolder()>/<MetaTable.getFolder()>/`.
- Desktop: `ExportSelectTablesDialogPresenter` collects checked tree item names and `TableExporterService` writes `<target>/<table>.html` and `<target>/lobs/…` on the JavaFX thread.
- Local web: `ArchiveRegistry` gives one `ArchiveLease` at a time per archive (others wait up to `siard.archives.lock-timeout`, 30 s, then 503); a lease may be closed from another thread. `ArchiveRegistry.onShutdown` closes all archives after waiting the lock timeout. The database preview (`DatabasePreviews`, design D1/D4/D5 of add-local-web-database-preview) is a job on a virtual thread with its own SSE stream and `DELETE` to cancel. The folder chooser and `POST /api/files/reveal` exist.

## Goals / Non-Goals

**Goals:**
- One export implementation in siard-api, used by the desktop and the local web app, streaming and safe.
- Web export as a cancellable job, following the database preview's job pattern.

**Non-Goals:**
- A format abstraction for CSV and others (a later change adds it when it has a second format).
- Progress or cancel in the desktop dialog (it keeps running on its thread as today).
- Changing `/api/events` or the archive registry's locking.

## Decisions

### D1 Streaming writer without Jsoup
`HtmlExport` writes the document start, one `<tr>` per record as it reads it from `TableRecordDispenser`, and the end, through a `BufferedWriter` in UTF-8. Every archive text goes through one `escape` (`&`, `<`, `>`, `"`, `'`) in `HtmlTemplate`; `HtmlTemplate.link(href, text)` escapes both. Jsoup is dropped from the export (it only pretty-printed and is what made large tables fail). Output is not pretty-printed beyond one line per row and cell.
Alternative: keep Jsoup on chunks (dona's suggestion). Rejected: a page is one document; streaming solves the size limit without chunking the output into several files.

### D2 New entry point `TableExport`
A new class in `ch.admin.bar.siard2.api.export`, modern style: built with the `Archive`, the selected tables as `(schema, table)` names, the target folder and an `ExportListener` (`rowsDone(table, n)`, `tableDone(table)`, `boolean cancelRequested()`). `run()` does:
1. resolve the tables (unknown → `ExportException`), compute names (D3), check targets (D5);
2. export table after table; check `cancelRequested()` after each row;
3. on cancel or any failure delete what it created (D6) and throw `ExportCancelledException` / `ExportException` with a message naming the path.
`Table.exportAsHtml(OutputStream, File)` stays for existing callers and uses the streaming writer; it keeps overwriting existing LOB files as before, because only `TableExport` promises not to overwrite (its callers check the target first).
`TableExport.check()` runs the checks of step 1 without writing, so the web job can answer a conflict synchronously (D8). File and table names are computed over the whole archive, so a table's file name does not depend on which other tables are selected.
Why not siard-utilities' `Progress`: it only knows percent; the web needs the current table. The web job converts rows to percent.

### D3 File names
`ExportNames.safe(name)`: replace `<>:"/\|?*` and control characters with `_`, strip trailing dots and spaces, empty → `_`, append `_` to reserved Windows names (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`, matched on the part before the first dot, ignoring case). Clashes (ignoring case, since Windows and macOS file systems usually do) get `_2`, `_3`, … in archive order: schemas among the target's schemas, tables among a schema's tables. The resolved path is checked to stay below the target (`normalize().startsWith(target)`); `..` cannot survive the replacement of `/` and `\` anyway, but `.` and `..` as whole names become `_` and `__` by the trailing-dot rule.

### D4 LOB paths
Internal LOB: the archive path minus the prefix `content/<schemaFolder>/<tableFolder>/` (when present), resolved below `<schema>/<table>/` and normalised; if the result is not below that folder, `ExportException` naming the archive path. Bytes are copied for binary LOBs; text LOBs are read with `Value.getReader()` and written as UTF-8. The cell links to `<table>/<path>` relative to the page, with each segment URL-encoded.
External LOB (`MetaValue.getAbsoluteLobFolder() != null`): the cell shows the escaped file name as text; no URI is built, no file is touched. **Deviation from the desktop**, required by AGENTS.md ("never open or fetch content an archive refers to without an explicit decision"): the decision is to not refer to it at all; copying external LOBs is deferred to a later change.

### D5 No overwrite
Before writing, for each selected table, `<schema>/<table>.html` and `<schema>/<table>/` must not exist (`Files.exists(path, NOFOLLOW_LINKS)`), and the target must be a writable folder. The first conflict fails the export before anything is created. Files are then created with `CREATE_NEW`, so a file appearing between check and write fails the export instead of being overwritten. Individual LOB files cannot clash because their table folder is new.

### D6 Clean-up
`TableExport` records each file and folder it creates, in order. On cancel or failure it closes the open streams first (Windows cannot delete an open file), then deletes the recorded entries in reverse order; a folder that existed before (target, an existing schema folder) is never recorded and never deleted. A delete that fails is logged and the rest continue; the error then names the leftover path.

### D7 Desktop
`TableExporterService` takes `(schema, table)` pairs and calls `TableExport`; the dialog's tree items carry their schema name (item value stays the display name). On `ExportException` the presenter opens `View.ERROR` with the message; success opens `View.EXPORT_SUCCESS` as today. It stays on the JavaFX thread (non-goal).

### D8 Web job (local backend, package `localwebapp.export`)
`TableExports` bean, modelled on `DatabasePreviews`: a virtual-thread executor; at most one export per archive (map `ArchiveId → Export`), a second `POST` answers 409 `export-running`. `POST` validates the request (format `html`, ≥ 1 table, absolute folder, tables exist), acquires the archive's lease in the request thread (404 / 503 as for every archive request), runs the target check of D5 synchronously (`TableExport.check()`) so a conflict answers 409 `export-target-exists` whose `detail` is the existing path relative to the folder (the frontend words the message in the interface language), after validating format, tables (unknown → 400; a table named twice is exported once) and folder (relative, missing or not writable → 400), then hands the lease to the job thread, which closes it when the export ends; closing a lease counts as use of the archive, so an export longer than the idle timeout does not get the archive closed right after it. Holding the lease for the whole run means no request can read or change the archive meanwhile: the modal dialog sends none and pauses React Query's reload on window focus while the export runs (it would wait and fail with 503), another tab waits and gets 503 after the lock timeout. Kept under `/api/archive-files/{id}/exports` because only the local app writes to paths the user chooses (as Save as).
Alternative: a second read-only `Archive` instance for the export, so browsing continues. Rejected with the modal dialog (decided in exploration): it would need a lock against Save on Windows.

Tests hold a running export through a package-private row hook of `TableExports` (set through a method, since tests reach the bean through its client proxy), like the replaceable starter of `FileManagerLauncher`.

### D9 Own SSE stream per export
`GET …/exports/{exportId}/events`, as preview D4: current state on subscribe, then changes throttled to whole-percent or table changes, ends after a final state. Payload `{"state":"running","percent":40,"table":"TSIMPLE","tablesDone":0,"tablesTotal":1}`, `{"state":"done","folder":"…"}`, `{"state":"failed","message":"…"}`, `{"state":"cancelled"}`, described as an OpenAPI schema. Percent is `rowsDone * 100 / rowsTotal` over `MetaTable.getRows()` of the selected tables (100 when there are no rows). The final state stays readable until the next export of the same archive replaces it (one entry per archive, a few bytes each), so it is readable at least until the archive is closed; no hook into the registry is needed.
Alternative: polling (my first proposal in exploration) — rejected to follow the preview's precedent, where the user chose a stream.

### D10 Cancel and shutdown
`DELETE …/exports/{exportId}` sets the cancel flag and answers 204; the job deletes its files (D6) and sends `cancelled`. `TableExports` observes `ShutdownEvent` with a higher priority than `ArchiveRegistry.onShutdown` (`@Priority`), cancels all running exports and waits for them (bounded by the lock timeout) so their files are deleted before the registry closes the archives. The agent's own exit after the last window closed goes through the same shutdown.

### D11 Frontend
- `ExportDialog` (local frontend): MUI `Dialog` with the schemas and, indented below each, its tables, each with a MUI `Checkbox` in a `FormControlLabel` (a schema's is indeterminate when some of its tables are checked), no new dependency; data from the existing `GET /api/archives/{id}` (schemas) and `GET /api/archives/{id}/schemas/{s}` (tables), whose React Query cache the browse views already fill; "Choose folder…" through `useFileChooser({mode: "folder"})`; Start / Cancel. After Start the same dialog shows progress (`LinearProgress` determinate), table and "n of m tables", Cancel; no `onClose` while running, so neither Escape nor a click outside closes it (this MUI version has no `disableEscapeKeyDown`). Done: "Show in file browser" (reveal API) and Close. Failed: message and OK.
- Archive page: outlined Export in `InspectActions`' left group next to Close; disabled with tooltip while `controls.changedCount > 0`, using the same `ReasonedButton` as Save.
- Start page: Export navigates to `/export`, which renders `OpenView` with a `purpose="export"` prop (title "Export SIARD archive"); after opening, it navigates to `/archives/{id}` with router state `{export: true}`, which opens the dialog once and is then replaced, so a reload does not reopen it.
- Event stream hook: the preview's `EventSource` handling is reused; if it lives inside `DatabasePreviewView`, it is moved to a small shared hook first.
- i18n keys in de, en, fr, it.

### Deviations from the desktop (recorded in `docs/sad/web-app-differences-from-desktop.md`)
Folder layout per schema and table; escaped HTML; external LOBs as name only; no overwrite; Cancel with clean-up; Export disabled with unsaved changes; start page goes through a `/export` page instead of a bare file dialog (like Open).

## Replaced test assertions

Searched: `siard-api/src/test` (export), `siard-suite-app/src/test` (no export tests), `siard-web/local/frontend/src/**/*.test.tsx`, `siard-web/local/frontend/e2e/`, backend tests (no export tests). Hits and their replacements:

| Existing assertion | Why it changes | Replacement |
|---|---|---|
| `HtmlExportTest.exportAsHtml`: `CUSTOMERS.html` equals `src/test/resources/export/CUSTOMERS.html` (Jsoup-formatted) | output is no longer pretty-printed by Jsoup | same test, expected file regenerated from the streaming writer and reviewed by diff: same rows, cells and texts, only whitespace differs |
| `HtmlExportTest.exportAsHtmlWithDatalink_TSIMPLE` / `_TCOMPLEX`: expected files contain `<a href="file:…">` for external LOBs | external LOBs become name only (D4) | same tests, expected files regenerated; additionally assert no `a` element and no `file:` in the external LOB cells (spec "Large objects outside the archive") |
| `StartView.test.tsx` "query text is ignored and pointer and keyboard activation are inert": loops over Upload and Export | Export navigates now | loop over Upload only; new test "export button navigates to /export" (pointer, Enter, Space) |
| `StartView.test.tsx` "without a session, Upload and Export stay inert and send no request" | same | Upload only; Export without a session covered by a new test: route `/export`, session warning, no token in requests |
| `e2e/start-feedback.spec.ts` activation loop: Export's `else` branch expects URL `/` and no dialog | same | Export gets its own branch like Open: URL `/export`, no dialog, `goBack` |
| `ArchiveEditing.test.tsx` "the bottom row has Close on the left and the draft's actions while there are changes": the row's buttons are `[Close]`, then `[Close, Discard, Save as, Save]` | the row gets Export next to Close (D11) | same test, lists `[Close, Export]` and `[Close, Export, Discard, Save as, Save]` |

`e2e/start-page.spec.ts` (layout of the export flow) and the hover/focus feedback assertions for Export are unchanged.

## Risks / Trade-offs

- [Export holds the archive lease for minutes; another tab's requests on that archive get 503 after 30 s] → accepted with the modal dialog; the 503 message says the archive is busy.
- [Shutdown waits for clean-up of a large LOB folder] → bounded by the lock timeout; leftovers are logged with their path.
- [Layout change breaks anyone relying on the desktop's old `lobs/` layout] → marked BREAKING in the proposal; old links in previously exported pages are unaffected since they are separate files.
- [Escaping changes how desktop output looks for values with markup] → intended; the old output was broken HTML for such values.
- [Text LOB as UTF-8 opened from `file://` may be shown with a wrong encoding by some browsers] → the bytes are correct; acceptable, the page itself declares UTF-8.
- [Windows: deleting a file still open by an antivirus scanner fails] → logged, remaining entries still deleted, the error names the leftover path.

## Migration Plan

No data migration. The desktop's next export uses the new layout; nothing reads old exports.

## Open Questions

- Exact wording of messages and the four translations; decided during implementation with the existing i18n style.
