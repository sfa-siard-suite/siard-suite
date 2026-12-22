# Proposal

## Why

The local web app writes its log only to the console, which users never see, so there is nothing to send to support when something goes wrong (issue #244, "I open the log file to send it to support"). The desktop app writes a log file and opens its folder from the menu.

## What Changes

- The local agent writes a log file of its own run: `siard-suite-local-<start time>-<process id>.log` in a `logs` folder of the per-OS application-data folder (`siard-suite-web`). Each instance writes its own file, so two running instances never share one.
- A run's file is capped in size: when it reaches the cap it is moved to one backup file (`.1`) and a new file starts, so a run keeps at most two files.
- At startup the agent keeps the 20 newest runs' log files and deletes older ones.
- The launch token never reaches the log file; the launch URL stays on the console.
- New API: `GET /api/log` (the last 100 lines, whether the file has more, and the file name and path of the current run's log) and `GET /api/log/file` (the whole current file as a download).
- New page `/log`: the last 100 lines (with a note when the file has more) and the time they were read, with Refresh, Download and Show in file browser (the current file selected, the earlier runs' files next to it).
- The toolbar gets an app menu with Info and Log file, prepared for later items such as Help and Quit. **Info moves from the toolbar into this menu.** The language menu stays a menu of its own.

Out of scope: a live stream of the log, a list of the earlier runs' files in the app, masking anything other than the launch token, Help and Quit.

## Capabilities

### New Capabilities

- `local-web-log-file`: the local agent's log file (location, naming, size cap, retention, no launch token), the API that reads it and the `/log` page.

### Modified Capabilities

- `local-web-ui`: new requirement for the app menu; the "Language menu" scenario "Narrow window" names the app menu button instead of Info.
- `local-web-start-page`: requirements that keep "the Info navigation" visible now keep the app menu visible, and Info is followed through the app menu.

## Impact

- `siard-web/local/backend`: log file configuration (path computed per OS, size cap, filter for the launch line), a startup cleanup of old log files, a log REST resource; OpenAPI description and generated client types updated.
- `siard-web/local/frontend`: app menu in the toolbar (`App.tsx`), `/log` route and page; tests that click Info open the menu first (`App.test.tsx`, `StartView.test.tsx`, `ArchiveEditing.test.tsx`, `e2e/smoke.spec.ts`, `e2e/language.spec.ts`).
- Test harnesses: the packaged-agent tests (`PackagedAgent`) and the e2e agent (`e2e/agent.ts`) write their logs to a temp folder, never to the user's real one.
- `siard-web/frontend-shared`: new translation texts; `menu.item.showLogFile` taken over from the desktop.
- Docs: `docs/sad/web-app-differences-from-desktop.md`.
- No new dependencies. Works the same on Windows, macOS and Linux.
