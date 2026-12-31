# AGENTS.md

SIARD Suite is a toolset for archiving relational databases in the **SIARD 2.2** (Software-Independent Archival of Relational Databases) format. It is developed and financed by the **Swiss Federal Archives (SFA/BAR)** and maintained by **Puzzle ITC AG**.

- **License**: CDDL-1.0
- **Supported platforms**: Windows, macOS, Linux

## What SIARD Suite does

- Archive relational databases into a standardized, software-independent format (`.siard` files)
- Restore SIARD archives back into databases
- Browse, search, and export archived data
- Supports: PostgreSQL, MySQL/MariaDB, Oracle, MS SQL Server, DB2, MS Access

## Monorepo structure
This is a **Gradle multi-module monorepo**. All modules live in the same repository and are built together.

| Module | Purpose |
|---|---|
| `siard-suite-app` | Desktop GUI application (JavaFX) |
| `siard-web/local` | Local web app replacing the JavaFX UI: `backend` (Quarkus agent, REST API) and `frontend` (React/TypeScript, served by the backend) |
| `siard-web/remote` | Server-hosted web app for the internal network: `backend` (Quarkus on `backend-core`, no `siard-cmd`/drivers, container image) and `frontend` (React/TypeScript) |
| `siard-web/backend-core` | Shared Quarkus backend library of the web apps (error format, archive registry and browsing API under `/api/archives`) |
| `siard-web/frontend-shared` | Shared frontend package of the web apps (theme, fonts, i18n, typed API client, test helpers) |
| `siard-cmd` | Command-line interface (`SiardFromDb`, `SiardToDb`) |
| `siard-api` | Core API for reading/writing SIARD files (JAXB-based) |
| `jdbc-base` | Abstract base JDBC wrapper with test fixtures |
| `jdbc-postgres` | PostgreSQL JDBC wrapper |
| `jdbc-mysql` | MySQL JDBC wrapper |
| `jdbc-mssql` | MS SQL Server JDBC wrapper |
| `jdbc-oracle` | Oracle JDBC wrapper |
| `jdbc-db2` | DB2 JDBC wrapper |
| `jdbc-access` | MS Access JDBC/ODBC wrapper |
| `sql-parser` | SQL parser (ANTLR-based) |
| `zip64-file` | ZIP64 file format handler |
| `siard-utilities` | Shared utility classes |

Web module boundaries (checked by `./gradlew :siard-web:check`): `backend-core` must not depend on `siard-cmd`, a `jdbc-*` module, a JDBC driver or a web app, the remote backend must not depend on `siard-cmd`, a `jdbc-*` module or a JDBC driver, and `frontend-shared` must not import from an app or handle sessions. See `siard-web/README.md`.

## Language & style

- **Java 21** — use modern Java features (records, sealed classes, pattern matching, text blocks) where appropriate in new code
- The codebase is in transition from a **legacy style** to a **modern style**:
    - **Legacy style** (mostly in `siard-cmd`, `siard-api`, most of `siard-utilities`, `jdbc-*`): C-style braces, Hungarian notation prefixes (`_s` for String, `_i` for int, `_b` for boolean, `_file` for File, etc.), verbose Javadoc block headers with `/*====*/` separators.
    - **Modern style** (mostly in `siard-suite-app` and newer `siard-cmd` classes): Standard Java conventions, no Hungarian notation, clean formatting, SLF4J logging.
- **New code always uses the modern style** — even inside legacy files. New files, classes, methods and fields get plain names, standard conventions and SLF4J logging, regardless of surrounding code. Mixed style within a file is expected during the transition.
- When touching legacy code, keep edits minimal and leave the surrounding legacy-style code as it is — do not reformat or modernise code you are not changing.
- A name says what the thing is or does, so that it is understood without looking up its type or its comment.
    - If a scope has two things of a kind, neither gets the general name: `siardFile` and `lobFolder`, not `path` and `lobFolder`.
    - A general name (`path`, `file`, `name`) is right only where any such thing can be passed, for example the parameter of a function that shows a file or a folder.
    - Words such as "other", "old", "new", "part" or "target" are fine if the code around them leaves only one meaning. If a reader has to ask "which one?" or "of what?", the name says it: `lobParentFolder`, not `otherFolder`; `incompleteSiardFile`, not `part`.
    - A method is named after what it does or answers: `mentionsPath`, not `names`.
    - A page or component is named after what the user does there: `SelectConnectionView`, not `ArchiveView`.
    - The same thing has the same name in backend, API and frontend.

## Unit tests (Java)

Structure for new test classes; leave existing tests as they are. Example: `MetaUniqueKeyImplTest` in `siard-api`.

- Before refactoring legacy code, write the tests first and run them against the unchanged code.
- Name the class `<ClassUnderTest>Test` and put it in the same package. Use JUnit 5 and Mockito.
- Name tests `should<Behaviour>` or `should<Behaviour>_<condition>`, for example `shouldAddColumn_escapesText`.
- Structure the body with `// given`, `// when` and `// then`. Leave out empty sections, and use `// when // then` when the call is part of the assertion.
- Create the class under test in a `@BeforeEach` method `setup()`. Move repeated preparation into small helpers such as `givenWritableArchive()`.
- Use real objects for plain data (for example the JAXB types) and mock only what is expensive to set up, such as the archive.
- Check results and state, not which methods were called, so that the code can be restructured without changing the tests.
- Cover the edge cases too: empty, one and several elements, missing values, invalid input, and rejected changes that must leave the state as it was.
- Use `@ParameterizedTest` when several inputs or methods follow the same rule.
- Group the tests of a larger class by topic with `// --- topic ---` comments, helpers last.

## Integration tests (Docker)

- The `siard-cmd` database integration tests (`integrationTestOracle`, `integrationTestPostgres`, `integrationTestMysql`, ...) start databases with Testcontainers. They need Docker access and a writable Gradle user home (`~/.gradle`).
- Run each Gradle test task as its own command. Do not chain it with other commands (`&&`, pipes), and process reports in a separate step.
- If a run fails before any database starts (Gradle lock/cache errors, `Can not connect to Ryuk`), it is a sandbox problem, not a test failure: stop and ask the user to allow the task outside the sandbox or to run it themselves. Do not disable Ryuk, override the Docker host or change test configuration to work around it.
- For timing comparisons, use `--rerun-tasks --no-build-cache` and exclude runs that never reached the database.




## Web apps (siard-web)

- Never open or fetch content an archive refers to (data links, external LOB folders, URLs, paths) without an explicit decision recorded in design.md.
- The desktop app is the reference for look and behaviour: follow its FXML/CSS for layout (frame, panes, fields, sizing) and its presenter for required fields and validators (`Validator.*`), and check its behaviour by running its code path on a fixture, not only by reading code. Record every deliberate deviation in design.md with its reason and add it to `docs/sad/web-app-differences-from-desktop.md`.
- The local app's user settings are stored by the agent (its SQLite database), never in browser storage: the agent's random port changes the page's origin on every launch.
- A list the backend always sends is marked required in the OpenAPI description (`@Schema(required = true)`), so the frontend needs no fallback for it.
- Archive metadata text is what siard-api returns (it turns raw line breaks into spaces): check scenario values through siard-api, not in the raw XML.
- Archive values are shown as stored, never translated (a boolean is `true`/`false`, not Yes/No in the interface language), as in the desktop; only the app's own labels are translated.
- A page's secondary action (one that opens a dialog or a side task) is an outlined button, like the archive page's Close; a contained button is for a step's primary action.
- A style value used in more than one file is defined once in `frontend-shared`, next to the theme (for example `ACTION_BUTTON_SIZE`). Search for it before adding a constant.
- A MUI Data Grid column whose values are objects (such as `CellDto`) has a `valueFormatter` that returns the text the cell shows, and its cell renderer shows that `formattedValue`: the grid's Ctrl+C copies the formatted value, so without it the copy is `[object Object]`.
- A status line that appears and goes above a grid or list keeps its height while empty, so the content below does not move; an e2e test checks that it stays in place.
- If a page would leave out a field the desktop shows although its data is available (in the API response or the archive's metadata), ask the user whether that is on purpose before implementing it, and record the answer as a deviation.

## Web app tests

- `./gradlew :siard-web:check` does not run the Playwright tests. Layout and viewport scenarios (for example 360 px) need an e2e test in `siard-web/local/frontend/e2e/`; run `./gradlew :siard-web:local:e2eTest` separately, as its own command.
- A Gradle run locks the project for every other Gradle process: agree with the user before a long run, and do not change sources while `just web-dev` or `just app-run` is in use. "Timeout waiting to lock file hash cache" means that another process, such as an open app, holds the lock.
- In the sandbox, Quarkus packaging (`openApiUpdate`, `e2eTest`) needs `JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR`, because `/tmp` is read-only. The first `e2eTest` downloads its browser from `cdn.playwright.dev`, `playwright.download.prss.microsoft.com` and `storage.googleapis.com`.
- Query long lists by text, not by role with an accessible name: a role query computes every element's accessible name on each `waitFor` retry and makes the test hit vitest's time limit on a busy machine.
- When a component test times out only in the full check, first measure where its time goes and reduce it if possible. Raise the time limit only when the time is inherent (for example fake-clock steps while a grid redraws), for that file only (`vi.setConfig({ testTimeout: ... })`), with a comment giving the reason, and tell the user that the limit was raised and why.
- CI also runs the backend tests on Windows, which refuses to delete a file that is open. A test closes every file, database and archive it opens before its temporary folder is removed, and never deletes or moves a file the app still holds open.

## Approach

- Think before acting. Read existing files before writing code.
- Be concise in output but thorough in reasoning.
- Prefer editing over rewriting whole files.
- Before renaming something that exists (file, class, field, API name), propose the new name with its reason and wait for the user's OK.
- Rename an identifier with the type checker's rename, or with a word-bounded replacement limited to the files that use it, and read the diff: a bulk replacement also changes same-named keys (for example a CSS `position`), which the type check does not catch.
- Do not re-read files you have already read unless the file may have changed.
- Test your code before declaring done.
- No sycophantic openers or closing fluff.
- Keep solutions simple and direct. No over-engineering.
- If unsure: say so. Never guess or invent file paths.
- User instructions always override this file.

## Efficiency

- Read before writing. Understand the problem before coding.
- No redundant file reads. Read each file once.
- One focused coding pass. Avoid write-delete-rewrite cycles.
- Test once, fix if needed, verify once. No unnecessary iterations.
