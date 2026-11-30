# Proposal

## Why

The local web app can open a SIARD archive, but users have to find the file in the chooser every time. The JavaFX app lists recently opened archives. The web app needs the same, styled like the saved-connections list users already know from the Archive workflow.

## What Changes

- New `/open` page, built like the `/archive` connection picker: a heading, a "Choose file…" action that starts the existing file chooser, and below it the list of recently opened archives, newest first.
- The agent records every successfully opened archive (`POST /api/archive-files` answers 201) in the existing SQLite store, keyed by its normalised absolute path. Opening the same file again only updates its last-opened time.
- New API: `GET /api/recent-files` (list) and `DELETE /api/recent-files/{id}` (remove an entry; the file itself is never touched).
- Each row shows the file name, its folder and the last-opened time. Selecting a row opens that archive. A "Remove from list" action removes the entry without a confirmation dialog.
- No limit on the number of entries, as for saved connections; users keep the list clean themselves.
- The start page's Open button navigates to `/open` instead of starting the chooser directly, which adds one click before the chooser. No API is removed.

Out of scope: a "clear list" action, checking whether listed files still exist, importing the JavaFX app's recent files, offering "remove from list" in the error shown when a listed file cannot be opened.

## Capabilities

### New Capabilities
- `local-web-recent-files`: recording, listing and removing recently opened archives, their persistence, and the `/open` page that shows them.

### Modified Capabilities
- `local-web-archive-inspection`: the Inspect workflow starts from the `/open` page instead of the start page; a failed open keeps the user on `/open`.
- `local-web-start-page`: "Open workflow entry point" changes from starting the chooser to navigating to `/open`; its chooser and cancel scenarios move to the `/open` page.

## Impact

- Backend (`siard-web/local/backend`): the SQLite connection handling of `SqliteConnectionStore` is shared with a new recent-files store in the same `siard-suite.db`; `ArchiveFilesResource` records successful opens; new `RecentFilesResource`; `openapi.yaml` regenerated.
- Frontend (`siard-web/local/frontend`): new `OpenView` and `/open` route; the open logic moves from `StartView` to `OpenView`; new translation keys in `frontend-shared/src/i18n/{de,fr,it,en}.json`.
- Tests: the start page's Open tests and the inspect tests that start from the start page move to the `/open` page.
- No new dependencies. Works the same on Windows, macOS and Linux (paths are stored as the agent's OS reports them).
