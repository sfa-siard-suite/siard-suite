# Tasks

Frontend commands run in `siard-web`. Scenario names refer to the specs of this change.

## 1. Wizard frame

- [x] 1.1 Let a step register an optional secondary action, outlined and left of the primary one, give both an optional `disabledReason`, and render the shared `ReasonedButton` in the action bar when it is set (design D5). Verify: new tests in `ArchiveWizardLayout.test.tsx` for the order of the two buttons, the tooltip on keyboard focus and for a click that does nothing; the existing primary action test passes unchanged.
- [x] 1.2 Extract the mapping from the preview's event stream to progress, failure, gone and session messages from `DatabasePreviewView` for use by both pages (D1). Verify: `DatabasePreviewView.test.tsx` passes unchanged.
- [x] 1.3 User step: approve replacing the assertions listed under "Changed test assertions" in design.md. The agent does not mark this done without the user's approval. (Approved by the user on 2026-12-22.)
- [x] 1.4 Add the "Metadata" step to `archiveSteps.ts`, its title in de, fr, it and en, and the route `/archive/metadata/:previewId` with a page that shows the stream's states (D1). Update the step tests per the matrix, after 1.3. Verify: tests "First step active", "Metadata step active", "Titles follow the interface language" and "Indicator does not depend on session data" pass.
- [x] 1.5 Register Next on the preview while the archive browser is shown, passing the connection form's router state on (D3, D9). Replace the preview's action bar test per the matrix, after 1.3. Verify: tests "Next opens the metadata step", "No way forward yet" and "Preview step action bar" pass.

## 2. Metadata page

- [x] 2.1 Build the page's three groups with prefilled values, `(...)` shown as empty, the read-only and editable field backgrounds, and texts in de, fr, it and en (D2, D6). Verify: tests "Fields of a new preview", "Entered values are not overwritten by a reload", "Metadata page without a session", "Archive cannot be loaded" and "No fields without a session"; `keys.test.ts` passes.
- [x] 2.2 Hold the draft in `ArchiveWizardLayout`, tagged with the preview id; Back returns to the preview without `DELETE` and hands the connection form's state back (D3). Verify: tests "Back and forward again", "Browser back and forward", "A new preview starts fresh", "Nothing in browser storage" and "Entered values are not sent"; a test that the preview's Back still fills in the connection form after a visit to the metadata page.
- [x] 2.3 Mark the mandatory fields and disable Archive database and Save metadata only with the tooltip (D5). Verify: tests "Page opens without errors", "Mandatory field left empty", "All mandatory fields filled" and "Metadata step action bar".
- [x] 2.4 Add the checkbox for storing large objects in a separate folder, created next to the archive file unless another one is chosen with the file chooser, with its help text and hints, "Archive views as tables" and the line that they only apply to Archive database (D6, D7). Verify: tests "Line shown", "Line follows the interface language", "No options without a session", "Help text says where large objects go", "Folder next to the archive file", "Chosen folder is shown with its path", "Back to the folder next to the archive file", "Cancelled folder choice", "Unchecking forgets the chosen folder" and "Folder chooser without a session".
- [x] 2.5 Open the save chooser from Archive database and Save metadata only with the cleaned suggested name; do nothing with the result (D8). Verify: tests "Suggested file name", "Database name with characters not allowed in file names", "Nothing happens after choosing", "Cancelled file choice" and "Target chooser without a session".
- [x] 2.6 Close the preview on a confirmed Cancel, and send no request while the page is idle (D4). Verify: tests "Connection open on the metadata page" (no `DELETE` after Next), "Closed after the idle timeout" (fake clock: no request in 31 minutes, then 404 on focus), "Cancel closes the preview" and "Session lost while filling in the form". That the timeout closes the connection is covered by the existing backend test "Idle preview is released".
- [x] 2.7 Show the entered values for copying when the preview is gone, with Back to the connection details (D10), and the message in de, fr, it and en. Verify: tests "Preview closed by another window", "Nothing entered", "Back from a closed preview" and "Closed preview without a session".
- [x] 2.8 Add the deviations to the "Archive Wizard" section of `docs/sad/web-app-differences-from-desktop.md`, each with web app, desktop, reason, change and applies to: archiving options as their own group; Archive database instead of Next, and a line saying which action the options apply to; disabled button instead of messages after a click; folder chosen with the file chooser and its path kept as chosen; contact hint as text instead of a tooltip; help text saying where large objects go without a folder; entered values kept when going back to the preview; entered values listed when the preview was closed (idle timeout or another window), while the desktop keeps its connection. Check the desktop's lowercased folder path, its failure on a path with spaces, and that it has no idle timeout for the connection, by running its code path first. Verify: the entries are present with all fields.

## 3. Integration checks

- [x] 3.1 Extend `e2e/archive-wizard.spec.ts` with the metadata page at 360 px and at the form steps' width ("Narrow metadata page", "Narrow viewport", "Action bar follows the step's content"), and with the computed field backgrounds ("Field backgrounds", "Mandatory field in error keeps its background"). Verify: `./gradlew :siard-web:local:e2eTest` passes, run as its own command.
- [x] 3.2 Run `npm run lint`, `npm run typecheck` and `npm test`, then `./gradlew :siard-web:check` as its own command. Verify: all pass.
- [x] 3.3 User step: run `just web-dev`, connect to a PostgreSQL database, go through Preview and Metadata, choose a folder and a target file, go back and forward, and compare the fields with the desktop app. The agent does not mark this done without the user's report.

## Workflow follow-up

- Run `/openspec-verify-change`, then archive the change after review.
- Next change: the archiving run, writing the file for "Save metadata only", and the result page (proposal, "Out of scope").
