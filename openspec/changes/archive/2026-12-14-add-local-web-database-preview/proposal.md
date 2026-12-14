# Proposal

## Why

The local web app's archive wizard ends after the connection details: the user cannot check that they reached the right database before archiving. Issue #228 asks for the desktop app's preview step: load the database's structure with progress and cancel, show understandable connection errors, and browse schemas, tables and columns, without ever storing the password.

## What Changes

- The connection details form's primary action becomes **Connect**: it keeps the current validation and the optional saving by name, then starts loading the database's structure. Submitting no longer returns to the picker. **BREAKING** for the details page's spec (submit target and the password rule).
- The password is sent to the agent in the request that starts the preview, held in memory only while that preview's database connection is open, and never persisted, logged or returned. Saved profiles still have no password.
- New agent API `/api/database-previews`: start a preview (`POST`), follow its progress and outcome on a server-sent event stream of its own (`GET .../{id}/events`), cancel or close it (`DELETE`).
- The agent loads the structure only (no table data) into a temporary archive, registers it in the existing archive registry and keeps the database connection open for the later download step. Closing, idle timeout and shutdown delete the temporary file and close the connection.
- A connection failure is reported as one of: wrong credentials, unknown host, server not reachable, or other, each with a localized message and a way back to the form with its values kept (password empty).
- New wizard step "Preview": a loading page with progress and Cancel, then the shared archive browse views on the temporary archive in a structure-only mode (no row counts, no data grid). Preview is the last step for now: Back and Cancel, no Next.
- The shared browse views get a structure-only mode.

Out of scope: the metadata editor and download steps (and therefore Next), a schema filter, "views as tables", MS Access and other file-based DBMS.

## Capabilities

### New Capabilities
- `local-web-database-preview`: connecting to a database from the local web app and previewing its structure — start, progress stream, cancel, error reporting, lifetime of the temporary archive and of the held connection, and the preview pages.

### Modified Capabilities
- `local-web-connections`: the password is sent with the preview request (still never stored, logged or returned); the details page's submit connects and opens the preview instead of returning to `/archive`.
- `local-web-archive-wizard`: a third step "Preview" in the step indicator and action bar (Back and Cancel, no primary action).
- `archive-browsing`: the shared browse views gain a structure-only mode that hides row counts and table rows.

## Impact

- `siard-web/local/backend`: new preview resource, job and connection holder; uses `siard-cmd` `MetaDataFromDb` and the bundled JDBC drivers (already dependencies). New OpenAPI paths. Integration test against PostgreSQL with Testcontainers (new test dependency, Docker needed).
- `siard-web/backend-core`: none (registry used as is).
- `siard-web/frontend-shared`: structure-only flag on the browse views; texts in de/fr/it/en.
- `siard-web/local/frontend`: Connect action, loading and preview routes, event stream client, step definition, e2e test for 360 px.
- `docs/sad/web-app-differences-from-desktop.md`: entries for deliberate deviations.
- Runs on Windows, macOS and Linux: temporary file in the platform temp directory, no OS-specific code.
