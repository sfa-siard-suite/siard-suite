# Tasks

Scenario names refer to the delta specs. Every new text exists in de, fr, it and en; `keys.test.ts` checks this.

## 1. siard-cmd and siard-api

- [x] 1.1 Add an optional table listener to `PrimaryDataFromDb` (table, position, number of tables), leaving `Progress` as it is (D6). Verify: a new unit test receives each table once, in order; without a listener the output is as before (`SiardCliOutputTest` passes).
- [x] 1.2 Close the result set, the statement and the table's writer when a table fails, and delete the temporary large-object folder also when copying from it fails (D4). Verify: a new test in which reading a table with large objects fails can delete the archive file afterwards and finds no `siard*` folder in its temporary directory. It also runs on Windows in CI.
- [x] 1.2a Delete the incomplete archive file when archiving with the CLI fails, because it can now be closed and would open like a complete one. Verify: `SiardFromDbTest`; an existing file is still refused and kept.
- [x] 1.3 Make `ExportNames` usable outside its package (D7). Verify: `:siard-api:test` passes unchanged.
- [x] 1.4 Run the PostgreSQL integration tests of `siard-cmd` as their own command. Verify: they pass. If the sandbox blocks Docker or the Gradle cache, ask the user to run them.

## 2. Agent: the run

- [x] 2.1 Let `DatabasePreviews` hand the ready preview's archive and connection to one run and take them back, open or closed; starting or deleting a preview answers 409 meanwhile (D5). Verify: tests "New preview during a run", "Preview deleted during a run", "New preview after a failed run" and "New preview during a run without a session"; existing preview tests pass.
- [x] 2.2 Add the run with its states, and `POST`, `GET`, `DELETE` and `PUT …/seen` with their checks (D1, D3). The registry says whether a file is open, sharing the check of "Save as" (D4). Verify: tests "Invalid request", "Preview not ready", "Target folder missing or read-only", "Target is open", "Start without a session", "Replaced run", "Read without a session", "Second run", "Two runs at the same moment", "Second run without a session"; `./gradlew :siard-web:local:backend:openApiUpdate` updates the description and the frontend's types.
- [x] 2.3 Write the metadata file: copy the preview's file to the part file, set the metadata, check it and rename it (D4, D7). Verify: tests "Metadata file is written", "Options are ignored", "Metadata run without a session", "Rejected start leaves nothing", and for the replaced target "Existing file is replaced at the end".
- [x] 2.4 Write the full archive: read the structure again, set the metadata, read the records without a query timeout, count them, rename (D4, D6). Verify against PostgreSQL: tests "Run starts", "Records and metadata are written", "Views as tables", "Slow query", "Content is not disclosed without a session" and "Records of a finished run".
- [x] 2.5 Write large objects to a folder named after the target, next to it (relative path) or in another chosen folder (`file:` URI), with safe names (D7). Verify: all scenarios of "Large objects in a folder of their own", with names that have a space and upper case; the moved archive is read through siard-api.
- [x] 2.5a Write to a part folder and swap it in at the end (D7): refuse an existing folder without permission, set the final path before closing. Verify: first a test that siard-api accepts the changed path after the last record and that a large object is then read from the renamed folder; all scenarios of "An existing folder for large objects is replaced only when confirmed"; a unit test that a link inside the old folder is deleted but not what it points to, and one that an existing `mydb_lobs.old` is kept.
- [x] 2.5b Save under the next free name if the old file or folder cannot be replaced, for both kinds of run (D4). Verify: all scenarios of "A complete archive is kept when the old one cannot be replaced", with a refused rename that works on every system, and one test with a really open file that runs on Windows only.
- [x] 2.6 Cancel and clean up: the flag, closing the connection after 10 seconds, deleting the part file and the created folders, rollback, and giving back or closing the preview before the final state is published (D3, D5, D12). Verify: all scenarios of "Cancel a run" ("Cancel during a long query" against PostgreSQL) and "Database connection of a run", and "Cancelled run leaves nothing", "Failed run leaves nothing", "Cancelled replacement" and "Other content in the chosen folder". No test deletes a file that is still open.
- [x] 2.7 Classify failures without driver messages in the answer or the log (D13). Verify: all scenarios of "Failures name their cause"; a unit test for each row of the table in D13.
- [x] 2.8 Send the run on `/api/events` after `connected` and on each change (D2). Verify: all scenarios of "Run state for every window"; `EventStreamTest` is extended and its existing cases pass.
- [x] 2.9 Cancel the run and clean up on shutdown, before the registry closes its archives (D11). Verify: tests "Last window closed", "Reload within the grace period" and "Requests without a session do not keep the run alive".

## 3. Run page and start

- [x] 3.1 User step: approve replacing the assertions listed under "Changed test assertions" in design.md. The agent does not mark this done without the user's approval. (Approved by the user on 2026-12-24.)
- [x] 3.2 Give the run from the window's event stream to the app through a context (D2). Verify: a test that a window opens one `/api/events` stream and that a run event reaches a consumer.
- [x] 3.3 Add the "Archiving" step and its route, and let a step hide Back and Cancel or confirm its own Cancel (D9). Update the step tests per the matrix, after 3.1. Verify: tests "Archiving step active", "Titles follow the interface language", "Indicator does not depend on session data" and "Run page action bar"; the other steps' action bar tests pass unchanged.
- [x] 3.4 Build the page for a running run, with Cancel and its confirmation (D9). Verify: all scenarios of "Run page while running" except "Narrow run page", and all of "Cancel on the run page".
- [x] 3.5 Build the result of both kinds and the failure (D9). Verify: all scenarios of "Result of a run" and "Failure is shown".
- [x] 3.6 Start the run from the metadata page and show why a start was refused (D1). Replace the test per the matrix, after 3.1. Verify: all scenarios of "Choose the target file and start".
- [x] 3.6a Ask before an existing folder for large objects is replaced, and send the start again (D7). Verify: all scenarios of "Confirm replacing the folder for large objects".
- [x] 3.6b User step: approve the changed check of the hint for another folder ("Changed test assertions" in design.md, second row). It was added after the approval in 3.1. The agent does not mark this done without the user's approval. (Approved by the user on 2026-12-25.)
- [x] 3.6c Say in the hint for another folder that a folder for this archive is created there, in de, fr, it and en, after 3.6b. Verify: all scenarios of "Folder for large objects".
- [x] 3.7 Refill the wizard's draft from the run on the way back, and clear it after a full archive (D9). Verify: all scenarios of "Entered values return after a run".
- [x] 3.8 Add this group's deviations from design.md to `docs/sad/web-app-differences-from-desktop.md`, in the file's format. Verify: each one was checked against the desktop's code or by running it.

## 4. Following a run from elsewhere

- [x] 4.1 User step: choose one of the sketches of the header indicator (D10). (The user chose the outlined chip, without the database name, on 2026-12-24.)
- [x] 4.2 Build the indicator with its running, done and failed states, the tooltip with the database name and the x (D10). Verify: all scenarios of "Run indicator in the header" except "Narrow header"; a test that the end is announced once and a percentage is not.
- [x] 4.3 Block a second run on the start page, on the wizard's pages and on the connection details (D8). Verify: tests "Disabled during a run", "Enabled again when the run ends", "Start page without a session during a run" and "Refusal shown on the connection details", and all scenarios of "Wizard pages during a run".
- [x] 4.4 Ask before a window is closed or reloaded during a run, but not when navigating (D11). Verify: tests "Browser asks" and "Navigation does not ask".
- [x] 4.5 Add this group's deviations (leaving does not cancel, one run at a time) to the same document. Verify: as in 3.8.

## 5. Integration checks

- [x] 5.1 Add e2e tests for the run page and the header at 360 px and for the run page at the form steps' width: "Narrow run page", "Narrow header", "Narrow viewport". The run's requests and events are answered by the test, as for the preview. Take screenshots of the start page, the archive page and every wizard step with the indicator, because the header is a shared frame. Verify: `./gradlew :siard-web:local:e2eTest` passes, run as its own command, and the screenshots are shown to the user.
- [x] 5.2 Run `npm run lint`, `npm run typecheck` and `npm test`, then `./gradlew :siard-web:check`, `./gradlew :siard-api:test` and `./gradlew :siard-cmd:test`, each as its own command. Verify: all pass.
- [x] 5.3 User step: run `just web-dev` and archive a PostgreSQL database with large objects in a folder. Leave the page and come back through the header; cancel once and check that no file is left; archive again into the same file and replace its folder for large objects; archive once with another folder; save only the metadata; open the archive. Open the same archive in the desktop app, compare the record counts and open a large object. The agent does not mark this done without the user's report. Reported by the user: all steps worked. 
- [ ] 5.4 User step: push the branch and check that the backend tests pass on `windows-latest`, above all those that delete the part file and the large-object folders. The agent does not mark this done without the user's report.

## Workflow follow-up

- Run `/openspec-verify-change`, then archive the change after review.
