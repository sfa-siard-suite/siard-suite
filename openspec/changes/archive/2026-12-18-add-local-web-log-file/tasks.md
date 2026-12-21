# Tasks

## 1. Backend: write the log file

- [x] 1.1 Add `LogFileConfigSource` (registered in `META-INF/services/org.eclipse.microprofile.config.spi.ConfigSource`) providing `quarkus.log.file.path` from `siard.agent.log-directory` or `ConnectionPaths.appDataDirectory()/logs`, creating the folders owner-only first; turn on `quarkus.log.file` with `rotation.max-file-size=10M` and `rotation.max-backup-index=1`; set `%test.quarkus.log.file.path` to a fixed file below `${java.io.tmpdir}/siard-suite-web-tests/logs` (design D1, D6). Verify with a unit test of the name and folder (pattern, pid, owner-only folders on POSIX, the override).
- [x] 1.2 Add the `console-only` `@LoggingFilter` for `LaunchUrlLogger` and link it with `quarkus.log.file.filter` (design D2); verify with a unit test that the filter rejects a `LaunchUrlLogger` record and accepts others.
- [x] 1.3 Make `PackagedAgent` pass `-Dsiard.agent.log-directory=<temp folder>` and give it access to that folder; add packaged-agent tests for "Started agent writes its file", "Two instances write two files", "Token only on the console" and "Folder readable only by the user" (POSIX only), and a test for "Size cap" with the cap lowered by a system property; verify with `./gradlew :siard-web:local:backend:quarkusIntTest`.

## 2. Backend: cleanup and API

- [x] 2.1 Add `LogFiles` (startup cleanup of all but the 20 newest runs, design D3); verify with `LogFilesTest` for "Older runs are deleted", "Other files stay" and "Undeletable file" (a file that cannot be deleted simulated through a replaceable delete step, so it works on every OS).
- [x] 2.2 Add `LogResource` with `GET /api/log` and `GET /api/log/file` (design D4); verify with `LogResourceTest` (own test profile and log folder) for "Last 100 lines", "Short file", "Exactly 100 lines", "Download the whole file", "File deleted meanwhile", "No other file can be read", "Reading requires a session", "Log content requires a session", "Reading the log needs a session" and "Cleanup is not reachable from the API" ("Token not in the downloaded file" needs the real launch line, so it is in the packaged-agent test of 1.3). Close every file before the temp folder is removed (Windows).
- [x] 2.3 Run `./gradlew :siard-web:local:backend:openApiUpdate` (with `JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR` in the sandbox) and `npm run gen:api` in `siard-web/local/frontend`; verify `openApiCheck` passes and `fileName`, `path`, `lines` and `truncated` are required in the generated `schema.d.ts`.

## 3. Frontend: app menu

- [x] 3.1 Add `menu.title`, `menu.item.showLogFile` (desktop texts unchanged), `log.title`, `log.lastLines`, `log.refresh`, `log.download`, `log.loadError`, `log.notFound`, `log.downloadError` and `log.readAt` in all four JSON files of `frontend-shared`; verify `typecheck` and `keys.test.ts` pass.
- [x] 3.2 Add `AppMenu` after `LanguageMenu` with Info and Log file as links, and remove the separate Info button (design D5); verify with tests for "Open Info and Log file", "Menu entries in the interface language", "Unsaved changes ask before leaving", "No app menu on the rejected launch link page" and "Menu without a session".
- [x] 3.3 Update the tests that click Info to open the app menu first: `App.test.tsx`, `StartView.test.tsx` (start page "Existing navigation and lifecycle survive"), `ArchiveEditing.test.tsx` ("about link"), `e2e/smoke.spec.ts` and `e2e/language.spec.ts` ("Narrow window": language and app menu buttons visible). Keep every assertion except the toolbar Info link, which becomes the menu entry. Verify the unit tests pass.

## 4. Frontend: log page

- [x] 4.1 Add the `/log` route and `LogView` (design D5); verify with tests for "Lines and actions", "Whole file shown", "Refresh shows new lines", "Time of the last read", "Download", "Download fails", "Show in file browser", "File browser cannot be opened", "File browser without a session", "Log cannot be read" and "Page without a session".
- [x] 4.2 Add an e2e test in `siard-web/local/frontend/e2e/` for the log page's "Narrow window" (360 px, long lines scroll within the box, buttons visible, Download saves a file named like the log) and the app menu at 360 px; make `e2e/agent.ts` pass `-Dsiard.agent.log-directory` to a temp folder; verify with `./gradlew :siard-web:local:e2eTest`, run as its own command.

## 5. Documentation

- [x] 5.1 Add the two deviations of design D7 to `docs/sad/web-app-differences-from-desktop.md`, and describe the log file (folder per OS, naming, size cap, retention, `siard.agent.log-directory`) in `siard-web/local/README.md`; verify each entry has Web app, Desktop, Reason and Applies to.

## 6. Integration check

- [x] 6.1 Run `./gradlew :siard-web:check` and verify it passes.
- [x] 6.2 User step: start the packaged local app on Windows, open Menu, then View log files, and check that the lines show, Download saves the file, and Show in file browser opens Explorer with the file selected in `%APPDATA%\siard-suite-web\logs`; start a second instance and check it writes its own file. The agent does not mark this done without the user's report.

## Workflow follow-up

- Archive the change after review; the archive creates `openspec/specs/local-web-log-file/spec.md` and updates `local-web-ui` and `local-web-start-page`.
