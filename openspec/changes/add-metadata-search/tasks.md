# Tasks

## 1. Backend search (backend-core)

- [x] 1.1 Add the request and response DTOs (`MetadataSearchRequest`, `MetadataSearchDto`, hit with `path`, `kind`, `name`, `parents`, `fields`; `kind` and field keys as enums; lists `@Schema(required = true)`) per design D4, and verify `./gradlew :siard-web:backend-core:compileJava` succeeds.
- [x] 1.2 Implement the walk over the in-memory `Archive` in tree order (D6) with one field-extractor list per kind matching the fields each web page shows (D2, D3), Unicode case-insensitive literal matching (D5), and draft values read in place of saved ones (changes validated with the `MetadataEdits` path and field rules, not applied). Verify with unit tests on `sample.siard`: TSIMPLE found by `tsimple` with `parents` `["SampleSchema"]`; `SampleSchema` found exactly once on the schema page and never on a group, Records or users/roles/privileges page; `änderung` matching a drafted `ÄNDERUNG 2024`; `.*` matched literally; a drafted value replacing the saved one in both directions; the archive's revision and records-read count unchanged; `MetadataSearchFieldsTest` checks that the searched fields per kind are the fields of that kind's browse API response, minus the listed exceptions (design D2).
- [x] 1.3 Add `POST /api/archives/{archiveId}/metadata/search` under one `ArchiveLease`, with 400 for a blank `q`, a negative `offset` or an unknown change path/field, 404 for an unknown archive, and stateless slicing of 100 hits from `offset`. Verify with `@QuarkusTest` resource tests for every API scenario of the spec, including 401 without a session (body contains neither `SampleSchema` nor `TSIMPLE`), consecutive pages without overlap and an offset beyond the end; tests close every archive they open (Windows CI).
- [x] 1.4 Update the committed `siard-web/backend-core/openapi.yaml` and the local and remote app descriptions (`openApiUpdate`, with `JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR` in the sandbox) and regenerate the typed client in `frontend-shared`. Verify `./gradlew :siard-web:check` passes, including the check that each app's description contains the shared paths unchanged.

## 2. Search dialog (frontend-shared)

- [x] 2.1 Add the i18n keys (de, en, fr, it) for the button, dialog title and text, Search, Close, the total "Found on n pages" with plural forms, "nothing found", "Show more", and the field-label map typed over the field-key enum (D2), reusing the labels the pages already show and adding a generic `Name` for names shown only in a page heading (D2). Verify `npm test` (including `keys.test.ts`) and `tsc` pass.
- [x] 2.2 Implement `MetadataSearchDialog` per D7: field and Search button in one form (Enter submits, disabled while blank), × with accessible name "Close" at the top right, closing with ×, Escape and backdrop, no bottom row; total; hit entries with title, `n: labels` and grey parents, wrapping; "Show more" as last list entry appending the next batch with the same `q` and draft; click navigates to the hit's page and closes. Verify with component tests: request body on Enter (`offset` 0, current draft as `changes`), hit rendering for TSIMPLE and for the database (`SIARD file`, no second line), nothing-found text, "Show more" sending `offset` 100 and disappearing at the end, navigation on click, error message on a 500, session warning without hits on 401, closed-archive message on 404, hits unchanged on window focus, and the two-tab case of design D9 (after another tab's save and a focus reload, the search sends the own draft and a hit opens a page showing the other tab's saved value).
- [x] 2.3 Add the "Search in metadata" button at the top right of the content pane in `ArchiveBrowser.tsx` on every page. Verify with a test in `ArchiveBrowser.test.tsx` that the button is present on the database, a table and a column page and opens the dialog, and that `./gradlew :siard-web:check` passes.

## 3. Layout and documentation

- [x] 3.1 Add `siard-web/local/frontend/e2e/metadata-search.spec.ts`: search `tsimple`, click the TSIMPLE hit and check the heading `Table TSIMPLE`; at 360 × 800 search `e` and check that field, Search and × are visible and the dialog's `scrollWidth` is at most its `clientWidth`. Verify by running `./gradlew :siard-web:local:e2eTest` as its own command.
- [x] 3.2 Compare the dialog with the desktop's search dialog by running the desktop app on `sample.siard` (same term, same hits apart from the recorded deviations), and add the deviations of design.md to `docs/sad/web-app-differences-from-desktop.md` (web app, desktop, reason, change `add-metadata-search`). Verify every row of the design's deviation table has an entry.
- [ ] 3.3 (User) Run the backend tests on Windows in CI (the pull request's `siard-web` workflow) and check that the metadata search tests pass and no temporary-folder cleanup fails. Report the result; the agent does not tick this off.

## 4. Preview after rebasing onto main

- [x] 4.1 Show the number of records in the structure-only mode (design D10): drop the `structureOnly` handling of `rows` in `TablesView` and `TableView`, keep hiding the "Records (n)" nodes and the records route. Verify with the structure-only tests in `ArchiveBrowser.test.tsx` (number `4` on TSIMPLE's page, a records column in the tables overview, no rows request) and `./gradlew :siard-web:check`.

## Workflow follow-up

- Archive the change after review.
- Follow-up change: add the desktop's × to the other web dialogs (see design.md, Follow-ups).
