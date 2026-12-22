# Tasks

## 1. siard-api: streaming, escaped table page

- [x] 1.1 Rewrite `HtmlExport` to write rows as it reads them through a UTF-8 `BufferedWriter`, without Jsoup (design D1); verify `./gradlew :siard-api:test --tests '*HtmlExport*'` compiles and a new test exports `SampleSchema.TSIMPLE` of `sample.siard` with one header cell per column and one row per record (spec "Table page content", both scenarios)
- [x] 1.2 Escape every archive text in `HtmlTemplate` (values, names, description, link text and href); verify new tests for "Markup in a value" and "Markup in metadata" parse the page with Jsoup (test scope only) and find no `script`, `img` or `b` element and the literal texts
- [x] 1.3 Ask the user to approve replacing the expected files of `HtmlExportTest` (design "Replaced test assertions", rows 1 and 2); only after approval regenerate `src/test/resources/export/CUSTOMERS.html`, `TSIMPLE.html`, `TCOMPLEX.html`, show the diff to the user, and verify `./gradlew :siard-api:test --tests '*HtmlExportTest*'` passes

## 2. siard-api: `TableExport` (layout, LOBs, safety, progress)

- [x] 2.1 Add `ExportNames` with the file name rules of design D3; verify unit tests for `a:b?` → `a_b_`, `CON` → `CON_`, `x/y` and `x_y` → `x_y`, `x_y_2`, `..` → `__`, and that every resolved path stays below the target (spec "File names valid on every platform")
- [x] 2.2 Add `TableExport` with `ExportListener` (design D2): resolves `(schema, table)` pairs, writes `<schema>/<table>.html`, fails on unknown tables; verify tests "One table of sample.siard", "Same table name in two schemas" (archive built in the test with siard-api) and "Unknown table is rejected"
- [x] 2.3 Internal LOBs below `<schema>/<table>/` with the prefix stripped, relative URL-encoded links, UTF-8 text LOBs, path check (design D4); verify tests "Binary and text LOBs of sample.siard" (bytes and characters equal) and "LOB path leaving its folder" (archive with a crafted `file` attribute built in the test)
- [x] 2.4 External LOBs as escaped name only, no file access (design D4); verify test "External LOBs of sql2008.siard": no `a` element in the `CCLOB` cells and the export succeeds without the external folder
- [x] 2.5 Up-front target check and `CREATE_NEW` writes (design D5); verify tests "Page already exists", "LOB folder already exists", "Unrelated files stay", "Target is not writable" (skipped on Windows if the folder cannot be made read-only there)
- [x] 2.6 Progress, cancel and clean-up in reverse creation order, streams closed first (design D6); verify tests "Progress of TSIMPLE", "Cancel deletes what was written", "Failure cleans up"; each test closes the archive before its temp folder is removed
- [x] 2.7 Large table test: generate an archive with one table whose page is at least 3× the heap and export it in a test task with `maxHeapSize = "64m"`; verify it passes (spec "Table larger than the memory")
- [x] 2.8 Let `Table.exportAsHtml(OutputStream, File)` use the streaming writer for existing callers; verify `./gradlew :siard-api:test` passes

## 3. Desktop

- [x] 3.1 `TableExporterService` takes `(schema, table)` pairs and runs `TableExport`; the dialog's tree items carry their schema (design D7); verify a test of `TableExporterService` exporting only `A.customer` of an archive with `A.customer` and `B.customer` writes `A/customer.html` only
- [x] 3.2 Show `View.ERROR` with the export's message on failure instead of the success dialog; verify by running the desktop (`./gradlew :siard-suite-app:run`) with `sample.siard`: export `TSIMPLE` to an empty folder (success, `SampleSchema/TSIMPLE.html` exists), then again to the same folder (error dialog names the file, file unchanged)

## 4. Local backend: export job

- [x] 4.1 `localwebapp.export`: request/state DTOs, `TableExports` bean (virtual-thread executor, one export per archive, lease handed to the job thread) and `POST /api/archive-files/{archiveId}/exports` (design D8); verify `@QuarkusTest`s for scenarios "Start", "Invalid request" (csv, no tables, unknown table, relative folder → 400), "File already exists" (409 `urn:siard-suite:export-target-exists`), "Second export of the same archive" (409 `urn:siard-suite:export-running`) and "Without a session" (401, no file)
- [x] 4.2 `GET …/exports/{exportId}/events` SSE stream (design D9); verify tests "Progress rises to done", "Failed export", "Subscribing after the end", "Unknown export or no session"
- [x] 4.3 `DELETE …/exports/{exportId}` (design D10); verify tests "Cancel while running" (slow export via a test listener), "Cancel after done", "Cancel without a session"
- [x] 4.4 Shutdown ordering: cancel and wait for running exports before `ArchiveRegistry.onShutdown` (design D10); verify tests "Last window closed during an export" (shutdown event fired in the test), "Archive close waits for the export" (with `ShortLockTimeoutProfile`) and "No session cannot end an export"
- [x] 4.5 Update the committed `openapi.yaml` (`JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR ./gradlew :siard-web:local:openApiUpdate` in the sandbox) and regenerate `schema.d.ts`; verify `./gradlew :siard-web:check` passes, including the module boundary checks

## 5. Local frontend

- [x] 5.1 Move the preview's `EventSource` handling into a shared hook if it is inside `DatabasePreviewView` (design D11); verify `DatabasePreviewView.test.tsx` passes unchanged
- [x] 5.2 `ExportDialog`: schema/table checkboxes, folder chooser, Start/Cancel; verify tests "Choose tables and folder", "Nothing chosen", "Another tab closed the archive" (404 → message, OK → `/`), "Window regains focus" (selection kept), "Without a session" (401 → session warning, no token in requests)
- [x] 5.3 Progress and result in the dialog; verify tests "Successful export" (reveal request with the folder), "Cancel from the dialog" (Escape and backdrop do not close while running), "Session lost while running", and the 409 `export-target-exists` message keeping the dialog open
- [x] 5.4 Export button in `InspectActions` next to Close, outlined, disabled with tooltip on unsaved changes; verify tests "Open the dialog", "Unsaved changes", "Without a session"
- [x] 5.5 i18n keys in de, en, fr, it; verify the existing i18n completeness test passes and no raw keys appear in the dialog tests run in all four languages
- [x] 5.6 Ask the user to approve replacing the Export assertions in `StartView.test.tsx` (design "Replaced test assertions", rows 3 and 4); only after approval implement the `/export` route (`OpenView` with `purpose="export"`, router state `{export: true}`) and change the tests; verify new tests "Export from the start page", "Back home and reload", "Export without a session" and the Upload-only inert tests pass

## 6. End-to-end and documentation

- [x] 6.1 Ask the user to approve changing the Export branch in `e2e/start-feedback.spec.ts` (design "Replaced test assertions", row 5); after approval change it and add `e2e/export.spec.ts`: open `sample.siard`, export `TSIMPLE` to a temp folder, wait for done, check `SampleSchema/TSIMPLE.html` exists; the dialog at 360 px has no horizontal scroll; verify `JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR ./gradlew :siard-web:local:e2eTest` passes (run as its own command)
- [x] 6.2 Add the deviations of design "Deviations from the desktop" to `docs/sad/web-app-differences-from-desktop.md`; verify each entry names the reason and links this change
- [x] 6.3 Mention the new export layout (per schema and table, external LOBs by name) in the desktop user manual's export section if it describes the layout; verify by grep for `lobs` in `docs/user-manual` that no outdated description remains

## 7. Integration

- [x] 7.1 Run `./gradlew :siard-api:test :siard-suite-app:test :siard-web:check` (each as its own command); verify all pass
- [x] 7.2 User step: push the branch and check the CI run on Windows (backend and siard-api tests). Check that the clean-up and target-not-writable tests pass and no test fails on deleting an open file. The agent marks this done only after the user reports the result (Windows CI passed, reported by the user on 2026-12-21, after pinning the siard-api test JVM's time zone.)
- [x] 7.3 User step: on Windows and macOS, export `TSIMPLE` from the local web app and from the desktop, open `TSIMPLE.html` in a browser, follow a LOB link and use "Show in file browser"; report the result (Windows: checked by the user on 2026-12-21. macOS: deferred, no machine available; as in earlier changes.)
