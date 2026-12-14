# Tasks

## 1. SIARD 2.1 upgrade on save: spike and fix

- [x] 1.1 In a throwaway test in `siard-api`, open a copy of `sql2008_2_1.siard` with `open(file)`, change one table description, `close()` it, reopen it and compare: `getVersion()` is `2.2`, the description is saved, and every table's rows equal those of the original. Record the result in design.md under D7; verify by the test's output.
- [x] 1.2 Do the same for a copy of `sql1999.siard` (SIARD 1.0) and record whether the result reopens and whether its tables are still 1.0. This only confirms why 1.0 is read-only. Verify by the recorded result in design.md.
- [x] 1.3 User step: check the two saved files from 1.1 and 1.2 with a SIARD validator the team uses (for example the DBPTK validator, `java -jar dbptk-app.jar validate -if <file>`) and report the result. If the 2.1 result is invalid, update the specs and design (2.1 read-only like 1.0) before continuing. Not marked done without the user's report.
- [x] 1.4 Delete the throwaway test; verify `git status` shows no file of it.
- [x] 1.5 In `ArchiveImpl.saveMetaData()`, make the 2.1 upgrade write the 2.2 `header/metadata.xsd` and `header/table.xsd` (replacing the 2.1 ones), as the 1.0 branch does (D7). Verify with a siard-api test on a copy of `sql2008_2_1.siard` for the scenario "Saved SIARD 2.1 archive is a valid 2.2 archive": after a description change and `close()`, the header entries equal those written by `create()`, there is no `siardversion/2.1/` folder, the version is `2.2`, the description is saved and every table's rows are unchanged; and run `./gradlew :siard-api:test` and, as a separate command, `:siard-suite-app:test`.

## 2. Backend: editability, revision and save (backend-core)

- [x] 2.1 Add `formatEditable`, `fileWritable` and `revision` to `ArchiveDto` and the registry entry (D4, D7). Verify with backend tests for `sample.siard` (true/true), `sql1999.siard` (`formatEditable` false), a read-only file copy (`fileWritable` false), the same revision on two requests, and 401 without a session.
- [x] 2.2 Add the table of editable fields per path kind and the change validation: unknown object, read-only field, blank mandatory field → 422 (D3). Verify with unit tests covering every editable field and the three 422 cases.
- [x] 2.3 Add `POST /api/archives/{archiveId}/metadata` with the registry's write cycle under the archive lock: revision check → 409, close cursors and the read-only instance, write, reopen, new revision (D5). Verify with tests: save and reopen for a column description; 409 after a change of the file's revision; 422 for SIARD 1.0 and for `fileWritable` false with unchanged bytes; 401 without a session with unchanged bytes; a request after the save still reads rows; a failed write followed by a failed reopen answers 500 with `urn:siard-suite:archive-not-reopened` and closes the archive (404 afterwards).
- [x] 2.4 Add the `cause` field to the problem details of failed saves, classified as in D15, for Save and Save as. Verify with backend tests for `missing` (file deleted after loading), `read-only` (file made read-only after loading), `other` with the system's text, the cause on `archive-not-reopened`, and 401 without a session carrying no cause; `disk-full` with an injected exception, and `in-use` with a Windows-only test (`@EnabledOnOs(WINDOWS)`) that holds the file open through a second channel without sharing write access (`ExtendedOpenOption.NOSHARE_WRITE`) while saving; it runs in CI on `windows-latest` through the backend step added in 7.3.
- [x] 2.5 Run `./gradlew :siard-web:backend-core:openApiUpdate :siard-web:local:backend:openApiUpdate` (with `JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR` in the sandbox), commit both `openapi.yaml`, and mark the new response fields required. Verify with `./gradlew :siard-web:check` (openApiCheck passes).

## 3. Backend: Save as (local backend)

- [x] 3.1 Add `POST /api/archive-files/{archiveId}/save-as`: revision check unless `acceptChangedFile` (409 with problem type `urn:siard-suite:archive-changed`, also used by 2.3), target validation (absolute → else 400; the source → 422; another registered archive → 409 with problem type `urn:siard-suite:target-open`; SIARD 1.0 → 422), copy to `<path>.part`, apply the changes as in 2.3, move it to `path`, open it in the source's place (closing the source only once it is open), add it to the recent files, delete the `.part` file on failure (D6). Verify with integration tests for each case, including an existing target keeping its bytes while the request runs and after a failure, unchanged source bytes, the new file holding the change, the recent-files order, and 401 without a session with no file created.
- [x] 3.2 Count running saves in the registry. Make the agent's idle exit and the shutdown's `closeAll` wait while the count is above 0 (D14). Verify with a test that closes the only event stream during a slowed-down save: the agent exits only after the save ended, and the saved file reopens with the new value.
- [x] 3.3 Extend the local backend's OpenAPI description and verify with `./gradlew :siard-web:check`.

## 4. Frontend: editable fields and draft (frontend-shared)

- [x] 4.1 Search the unit and e2e tests (`frontend-shared/src/**/*.test.tsx`, `local/frontend/src/**/*.test.tsx`, `local/frontend/e2e/`) for assertions on the look of metadata fields. Note in design.md which ones change because read-only fields move to `#f5f7fa`. Verify by the list in design.md.
- [x] 4.2 Split `MetadataField` into read-only and editable variants with the desktop's backgrounds, the mandatory `*`, "Mandatory field", the 2 px accent border and the "changed" dot with its accessible name (D9). Verify with unit tests for each state and the existing browse tests unchanged when editing is off.
- [x] 4.3 Add the `editing` option and the optional `saveAs` target and `renderActions` to `ArchiveBrowser` (D1). Add the draft context (D2): changes by path and field, "changed back", tree dots on the page and its parents, and the keep-alive request every 10 minutes while dirty (D11). Make exactly the fields of the spec editable on every page. Show the SIARD 1.0 note. Verify with unit tests for the spec scenarios of "Editable metadata fields", "Editing is enabled by the host app", "Look of editable, read-only and changed fields" and "One draft per open archive" (fake timers for the keep-alive).
- [x] 4.4 Provide the changed-fields count and the Discard, Save as and Save actions to the host page (D13), and add the overwrite dialog (with the 2.1 warning), the conflict dialog and the disabled Save and Save as with their tooltips, as focusable `aria-disabled` buttons (D7, D10). Verify with unit tests for "Action bar for unsaved changes", "Save asks before overwriting" and "Save refuses a changed file", using mocked API responses 200, 401, 409, 422 and 500 (including `urn:siard-suite:archive-not-reopened`), and that each of the two tooltips shows on hover and on keyboard focus while activating the disabled button sends no request.
- [x] 4.5 Add the "Saving…" dialog shown while a Save or Save as request runs (D13). Verify with unit tests for the scenarios of "Saving is shown until it ends", using delayed mocked responses.
- [x] 4.6 Turn the "Saving…" dialog into the error dialog for every save error other than 401 and 409-changed, with the cause's message in the interface language (D10, D15). Verify with unit tests for the scenarios of "Save errors name their cause", with mocked responses for each cause, 404 and 422.
- [x] 4.7 Add the lost-archive view with the list of all unsaved changes (D16). Verify with unit tests for the scenarios of "A lost archive keeps the unsaved changes readable", including that no archive request follows and Close leaves without the leave dialog.
- [x] 4.8 Add all new texts in de, fr, it and en. Verify with the existing i18n completeness test.

## 5. Frontend: local app wiring (local frontend)

- [x] 5.1 Enable editing on the inspect page, render the count and the Discard, Save as and Save actions in its bottom button row next to Close (D13), and pass the `saveAs` target: `choose` opens the chooser in save mode with `.siard`, `save` calls `POST /api/archive-files/{archiveId}/save-as`, and `onSaved` navigates to the new archive (D1, D6); the shared views already show the explanation dialog, set `acceptChangedFile` and name a target open in the app (D10). Verify with unit tests for the navigation, the chooser call and the scenarios of "Save as tells when the file changed meanwhile".
- [x] 5.2 Add the leave dialog with Stay, Discard, Save as and Save for Close and the app's own links, checked in their `onClick` (D8), and the `beforeunload` warning while dirty and not after a 401 (D12). Verify with unit tests for each scenario of "Leaving an archive with unsaved changes" and "The browser warns before a tab with unsaved changes is closed".
- [x] 5.3 Add Playwright tests in `local/frontend/e2e/` with a writable copy of `sample.siard`:
  - edit, Save with Overwrite, then reopen and see the value;
  - Save as to a new file, with the original unchanged;
  - Close with changes and Discard;
  - two pages on the same file giving the 409 dialog;
  - `sql1999.siard` read-only;
  - the layout at 360 px width with the action bar shown.

  Verify by running `./gradlew :siard-web:local:e2eTest` as its own command.

## 6. Documentation

- [x] 6.1 Add the seven deviations of design.md's table to `docs/sad/web-app-differences-from-desktop.md` in its entry format (web app, desktop, reason, change, applies to); mark the read-only original query and source as a bug fix of the desktop app. Verify by reading the rendered file.

## 7. Integration and platforms

- [x] 7.1 Run `./gradlew :siard-web:check` and, as separate commands, `./gradlew :siard-web:local:e2eTest`, `:siard-api:test` and `:siard-suite-app:test`; all pass.
- [x] 7.2 User step: on Linux (Pop!_OS), start the local app from this branch (`./gradlew :siard-web:local:backend:quarkusDev`) and check on a copy of `sample.siard`:
  - edit, Save (Overwrite) and Save as;
  - Save on a copy made read-only with `chmod a-w`, which keeps Save disabled with its tooltip; Save as works;
  - Close with changes and the leave dialog;
  - the tab-close and reload warning.

  Report the results. Not marked done without the user's report.
- [x] 7.3 Add a step "Backend tests (core, local app)" to the "Local web app" job in `.github/workflows/ci.yml` that runs `./gradlew :siard-web:backend-core:test :siard-web:local:backend:test` when `runner.os != 'Linux'` (Linux already runs them through `:siard-web:check`). Check first that these tasks do not trigger the frontend's lint or Prettier checks, which fail on a Windows checkout with CRLF line endings. Verify with `./gradlew :siard-web:backend-core:test :siard-web:local:backend:test` on Linux and by the CI run of 7.4.
- [x] 7.4 User step: open a draft pull request of this branch to `main` (`gh pr create --draft --base main`); CI runs on it and on every further push. Check that the jobs "Local web app (windows-latest)" and "Local web app (macos-latest)" pass, including the new backend step with the Windows-only `in-use` test and the Playwright tests of this change. Report the result. Not marked done without the user's report.
- [x] 7.5 Run the openspec-verify-change skill on this change and fix any CRITICAL issue it reports.

## Workflow follow-up

- Done: create Ticket for the required follow-up change for converting SIARD 1.0 on Save as (design.md, follow-up 1).
- Archive this change after review.
