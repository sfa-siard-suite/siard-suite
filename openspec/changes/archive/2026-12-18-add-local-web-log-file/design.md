# Design

## Context

See proposal.md - Why. The agent logs through Quarkus' JBoss log manager to the console only; logback is excluded in `build.gradle.kts`. The per-OS application-data folder is computed by `ConnectionPaths.appDataDirectory()` (`%APPDATA%\siard-suite-web`, `~/Library/Application Support/siard-suite-web`, `~/.local/share/siard-suite-web`), and `AppDatabase` creates it owner-only for the SQLite file, unless it already exists. `POST /api/files/reveal` (`FileManagerLauncher`) already shows a file selected in the system file manager on all three platforms. `LaunchUrlLogger` logs the launch URL with its token at INFO. The toolbar has the language menu and an Info link; leaving the archive page with unsaved changes asks first through the navigation blocker (`useBlocker` in `InspectActions`).

## Goals / Non-Goals

**Goals:**
- The file holds everything the console shows from the start of Quarkus on, except the launch token.
- Tests never write into the user's real application-data folder.

**Non-Goals:**
- Changing log levels or formats: the file gets what the console gets (Quarkus defaults, INFO).
- Showing earlier runs' files in the app: the file browser shows them next to the current one.

## Decisions

### D1: Quarkus' file handler, with the path from a config source

`application.properties` turns on `quarkus.log.file` with `rotation.max-file-size=10M` and `rotation.max-backup-index=1`. The path comes from a small `ConfigSource` (`LogFileConfigSource`, registered through `META-INF/services/org.eclipse.microprofile.config.spi.ConfigSource`) that provides `quarkus.log.file.path`. It computes the name once per JVM from the start time (local time, `yyyy-MM-dd'T'HH-mm-ss`) and `ProcessHandle.current().pid()`. The folder is `siard.agent.log-directory` (a system property or `SIARD_AGENT_LOG_DIRECTORY`) if set, otherwise `ConnectionPaths.appDataDirectory()/logs`.

The config source creates the application-data folder and `logs` with `ConnectionPaths.createUserOnlyDirectory` before it returns the path. The handler creates missing parent folders itself (`FileHandler` calls `mkdirs()`), with default permissions. If it ran first, the application-data folder would exist with the umask's permissions, and `AppDatabase` leaves an existing folder as it is, so the database folder would no longer be owner-only.

- *Alternative: a startup bean that attaches a handler to the root logger.* Rejected: it misses everything logged before the bean runs, including a failed start, which is exactly what support needs.
- *Alternative: the launcher passes `-Dquarkus.log.file.path`.* Rejected: the start scripts and jpackage launchers would each have to compute the per-OS folder.

**Why one backup and not none:** with `max-backup-index=0`, `SizeRotatingFileHandler` never rotates (`currentSize > rotateSize && maxBackupIndex > 0`, jboss-logmanager 3.2.2), so the file would grow without limit. With 1, a run keeps at most its file and one `.1` file, about 20 MB.

### D2: Keep the launch line out of the file with a logging filter

A `@LoggingFilter(name = "console-only")` class rejects records of the logger `LaunchUrlLogger`, and `quarkus.log.file.filter=console-only` applies it to the file handler only. The console still shows the launch URL. The file still shows the port, from Quarkus' own "Listening on" line.

- *Alternative: mask `token=` in every line.* Rejected: it needs a rewriting filter for one known line.

### D3: Cleanup of old runs at startup

`LogFiles` observes `StartupEvent`. It lists the log folder, keeps the names matching `siard-suite-local-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d+)\.log(\.1)?`, groups them by run, sorts the runs by name descending (start time first, so the newest come first), keeps the first 20 runs (the own run is the newest) and deletes the others' files. A failed delete is logged at WARN and skipped. Other files and folders are not touched.

Sorting by name uses the local time in the name. A clock change can misorder runs within one hour, which only affects which of two runs around the change is deleted first.

### D4: Log API reads only the current file

`LogResource` under `/api/log` takes the current path from the config (`quarkus.log.file.path`), never from the request.
- `GET /api/log` returns `{fileName, path, lines, truncated}`. It reads the file as UTF-8 (malformed bytes replaced) and keeps the last 100 lines in a deque; `truncated` is true if it dropped a line, so the page can tell a file of exactly 100 lines from a longer one. The file is at most 10 MB, so reading it whole is fine for one user.
- `GET /api/log/file` streams the file with `Content-Disposition: attachment; filename="<name>"`, like the LOB download in `ArchiveResource`.
- A missing file answers 404 as a problem response. `fileName`, `path`, `lines` and `truncated` are marked required in the OpenAPI description.

On Windows, reading a file the handler holds open works, because the handler does not lock it against reading.

### D5: App menu and log page in the frontend

`AppMenu` sits in the toolbar after `LanguageMenu`, only when `navigation` is true. It is an icon button (`Menu` icon from `@mui/icons-material`) with the accessible name `t("menu.title")` and an MUI `Menu`. Its items are plain links to `/about` and `/log`; the archive page's navigation blocker asks first with unsaved changes, as for the Info link today. The separate Info button is removed.

`LogView` at `/log` follows the About page's layout: an `h1` heading styled `h5`, then the content in a `Stack`. It uses `$api.useQuery("get", "/api/log")`. The lines are shown in a `Box component="pre"` with a monospace font, `overflow: auto` and a maximum height, so long lines scroll inside the box at 360 px. Above the box the page shows the time the lines were read (`dataUpdatedAt`, as `hh:mm:ss` in the UI language), and, if `truncated`, a note that only the last 100 lines are shown and that Download has the whole file. Refresh calls `refetch` and is disabled while a read runs, so the new time is its feedback. Show in file browser posts the path to `/api/files/reveal`, as the file chooser does. The texts reuse `fileChooser.reveal` and `fileChooser.error.revealFailed`. A 401 shows `session.missing` as a warning, as `AboutView` does: for the page, and for Download and Show in file browser.

Download fetches `/api/log/file` through `fetchClient` (`parseAs: "blob"`) and saves the result through a temporary object URL and a link with `download`. Only an OK answer is saved; a 404 shows `log.notFound` and other errors `log.downloadError`.

- *Alternative: a plain link to `/api/log/file` with `download`.* Rejected: the browser saves whatever comes back, so an expired session or a deleted file would be saved as the log file.

Texts: `menu.title` (new: Menu, Menü, Menu, Menu), `menu.item.showLogFile` taken over from the desktop unchanged (View log files, Logdateien anzeigen, Afficher les fichiers journaux, Visualizzare i file di registro), and new `log.title`, `log.lastLines`, `log.refresh`, `log.download`, `log.loadError`, `log.notFound`, `log.downloadError`, `log.readAt`.

### D6: Test harnesses use a temp log folder

`PackagedAgent` (backend integration tests) and `e2e/agent.ts` pass `-Dsiard.agent.log-directory=<temp folder>` next to their temp database. The config source reads only system properties and environment variables, so the `%test` profile sets `quarkus.log.file.path` itself, to a fixed file below `${java.io.tmpdir}/siard-suite-web-tests/logs` (`application.properties` has the higher ordinal). Tests that need their own file override it with a test profile.

### D7: Deviations from the desktop app

To be added to `docs/sad/web-app-differences-from-desktop.md`:
- **Log files.** Web app: one file per run in the application-data folder, at most 10 MB plus one backup, the 20 newest runs kept, no launch token. Desktop: one rolling file `~/SIARD-Suite/siard-suite.log`, 50 MB per file, up to 10 files. Reason: two instances of the web app can run at the same time, and sharing one file breaks its rotation on Windows. Applies to: local app.
- **The log is shown in the app.** Web app: View log files opens a page with the last 100 lines, Download and Show in file browser. Desktop: the menu item opens the file's folder. Reason: requested in issue #244. Applies to: local app.

## Risks / Trade-offs

- [A config source might be read before the service-loaded source is available for logging setup] → It is checked first by the "Started agent writes its file" test on the packaged agent. If it fails, `quarkus.log.file.path` can be set by a `ConfigSourceFactory` or, as a last resort, by the launchers.
- [`@QuarkusTest` runs in one JVM, so all test classes of a profile share one log file] → Tests that check file content use their own test profile and folder.
- [A run that logs heavily loses its oldest lines when the `.1` file is replaced] → Accepted: 20 MB per run is far more than a normal run writes.

## Migration Plan

None: the first start of the new version creates the `logs` folder. Rolling back leaves the folder unused.
