# Proposal

## Why

The metadata page of the archive wizard has the actions "Archive database" and "Save metadata only", but neither writes a file yet. This change makes them work, so that a user can archive a database with the local web app, see that the archive is complete, and find it.

## What Changes

- "Archive database" and "Save metadata only" write the chosen `.siard` file and open a new last wizard step, one page for progress and result.
- While archiving, the page shows the current table, a progress bar and "3 of 12 tables", with Cancel (asks for confirmation).
- The target file appears only when it is complete. After a cancel or a failure nothing the run wrote is left, and a file the user agreed to replace is unchanged.
- The result shows the number of records in total and per table and the file's path, with "Show in file browser", "Open archive" and "Home". After "Save metadata only" there are no counts, and "Back to metadata" allows archiving the full database without connecting again.
- A failure says why, and "Back to metadata" returns with the entered values.
- Large objects go into the chosen folder only if none of their subfolders exists there yet; otherwise nothing is archived and the user chooses another folder.
- Leaving the page does not stop archiving. A new indicator in the app's header shows the progress and, until it is seen or dismissed, the result. Closing or reloading the tab asks first. When SIARD Suite exits, the run is cancelled and cleaned up.
- One run at a time: during a run, Archive on the start page is disabled with a tooltip, and the wizard's pages say that a database is being archived.
- The database connection is closed as soon as archiving succeeds. After a cancel or a failure it stays open for another try, up to the existing 30-minute limit.

Out of scope:

- Several runs at the same time.
- Continuing an interrupted run.
- Database systems the preview does not support yet, and options such as a query timeout.
- Cancel and clean-up in the desktop app.

## Capabilities

### New Capabilities
- `local-web-archive-run`: writing a database or only its metadata to a SIARD file from the local web app: start, progress, cancel, result, failure, and the header indicator.

### Modified Capabilities
- `local-web-archive-metadata-step`: "Choose the target file" is replaced by "Choose the target file and start": choosing a file starts a run instead of doing nothing.
- `local-web-archive-wizard`: a fifth step "Archiving", its action bar, and the wizard's pages during a run.
- `local-web-database-preview`: while a run uses the preview's database connection, requests to close that preview or start another are refused, so that the run isn't interrupted.
- `local-web-start-page`: Archive is disabled during a run.

## Impact

- `siard-web/local/backend`: new package `archiving` with `/api/archive-runs`; a new event on `/api/events`; the preview hands its connection to the run.
- `siard-web/backend-core`: the archive registry can say whether a file is open.
- `siard-web/local/frontend`: run page, header indicator, metadata page, wizard frame, start page.
- `siard-web/frontend-shared`: texts in de, fr, it and en.
- `siard-cmd`: `PrimaryDataFromDb` reports the current table and closes what it opened when it fails. The desktop and the CLI behave as before.
- `siard-api`: safe folder names become usable outside the export; the temporary large-object folder is deleted also after a failure.
- `docs/sad/web-app-differences-from-desktop.md`: new deviations.
- No new dependency. Windows, macOS and Linux.
