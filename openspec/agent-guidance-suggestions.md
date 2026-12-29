## Harness Suggestions

Suggestion: [add-local-web-log-file] in AGENTS.md
Reason: Add to "Web app tests": a test that puts a file path into a request URL encodes it (`URLEncoder`), most of all with RestAssured's `urlEncodingEnabled(false)`. `LogResourceTest` passed on Linux (`/tmp/...`) but failed on the Windows CI with `URISyntaxException`, because a Windows path has a drive letter and backslashes.

Suggestion: [add-local-web-log-file] in AGENTS.md
Reason: Add to "Web app tests": the frontend's `src/api/schema.d.ts` is generated and gitignored, so after a rebase or pull that changes `openapi.yaml` it is out of date; run `npm run gen:api` (or `openapi-typescript ../openapi.yaml -o src/api/schema.d.ts`) before `tsc`. After the rebase onto main, `tsc` reported missing `/api/log` types that were only stale generated code.

Suggestion: [upgrade-oracle-jdbc-driver] in AGENTS.md
Reason: Add to "Approach": replacing a bundled dependency updates its licence text in every copy (`jdbc-*/doc/licenses`, `siard-cmd/doc/licenses`, `siard-suite-app/licenses`) and its entry in the user manual. The task named only the `jdbc-oracle` copy, so the desktop distribution would have shipped the old driver's OTN licence.

Suggestion: [upgrade-oracle-jdbc-driver] in AGENTS.md
Reason: Add to "Integration tests (Docker)": a test that archives a database also asserts the archived content it is about, not only exit code 0. `PackagesIT` checked only the exit code, so archived routine parameters could have changed with the new driver without a failing test.

Suggestion: [increase-oracle-fetch-size] in openspec/config.yaml
Reason: Add to `rules.tasks`: a check that can only happen after the release or depends on someone outside the team goes under "Workflow follow-up", not as a checkbox task. The reporter's re-test of #284 needed a release, so its task blocked archiving and had to be ticked with a note although it was not done.

## Processed

- [add-archive-run] specific names, with examples: AGENTS.md "Language & style" (2026-12-29).
- [add-archive-run] ask before renaming something that exists: AGENTS.md "Approach" (2026-12-29).
- [add-archive-run] Gradle lock, long runs and source changes while the user's app runs: AGENTS.md "Web app tests" (2026-12-29).
- [add-archive-metadata-step] sketches before a new kind of control, screenshots of every page after a shared frame change: config.yaml `rules.design` (2026-12-23).
- [add-archive-metadata-step] style values used in several files defined once in `frontend-shared`: AGENTS.md "Web apps (siard-web)" (2026-12-23).
- [add-local-web-database-preview] required fields and validators from the desktop presenter: AGENTS.md "Web apps (siard-web)" (2026-12-22).
- [add-local-web-database-preview] + [add-html-table-export] a resource kept beyond its request states its locks, concurrent use and idle timeout: config.yaml `rules.design` (2026-12-22).
- [add-local-web-database-preview] width and frame per page state: config.yaml `rules.design`, sibling-layout rule, without an e2e test per state (2026-12-22).
- [add-local-web-language-switcher] all three Playwright download hosts: AGENTS.md "Web app tests" (2026-12-22).
- [add-local-web-language-switcher] user settings stored by the agent, not in browser storage: AGENTS.md "Web apps (siard-web)" (2026-12-22).
- [add-local-web-language-switcher] no `@testing-library/user-event`: dropped, visible in package.json (2026-12-22).
- [add-html-table-export] focus-reload scenarios in every step that holds state, also a running job: config.yaml `rules.specs` (2026-12-22).
- [improve-table-search] a status line above a grid or list keeps its height, with an e2e test: AGENTS.md "Web apps (siard-web)" (2026-12-22).
- [improve-table-search] renames with the type checker or word-bounded and file-limited, diff read: AGENTS.md "Approach" (2026-12-22).
- [improve-table-search] a grid column with object values has a `valueFormatter` and its renderer shows `formattedValue`, so Ctrl+C copies the shown text: AGENTS.md "Web apps (siard-web)" (2026-12-22).
- [improve-table-search] measure and reduce a test's time before raising its time limit, then only per file, with a reason, and tell the user: AGENTS.md "Web app tests" (2026-12-22).
- [add-metadata-search] ask before leaving out a desktop field whose data is available: AGENTS.md "Web apps (siard-web)" (2026-12-17).
- [add-metadata-search] query long lists by text in tests: AGENTS.md "Web app tests" (2026-12-17).
- [add-metadata-search] archive values shown as stored, never translated: AGENTS.md "Web apps (siard-web)" (2026-12-17).
- [add-metadata-search] secondary actions as outlined buttons: AGENTS.md "Web apps (siard-web)" (2026-12-17).
- [local-web-archive-wizard] authorization scenario for the local web app: config.yaml `rules.specs` now names the missing/invalid session case (2026-11-20).
- [fix-postgres-import-memory] scenario rule not enforced: config.yaml `operations.apply` now treats a missing scenario type as CRITICAL during verification (2026-11-20).
- [consolidate-oracle-regression-fixtures] Testcontainers in sandbox: AGENTS.md "Integration tests (Docker)" section (2026-11-20).
- [consolidate-oracle-regression-fixtures] removing replaced tests: config.yaml `rules.tasks` equivalence matrix + approval rule (2026-11-20).
- [connection-profile-management] session case for UI pages and storage: config.yaml `rules.specs` now defines both (2026-12-01).
- [connection-profile-management] e2e tests not in `:siard-web:check`: AGENTS.md "Web app tests" section (2026-12-01).
- [add-recent-files] sandbox temp dir and Playwright download: AGENTS.md "Web app tests" section (2026-12-01).
- [add-recent-files] Gradle lock rule for all tasks: dropped, not needed (2026-12-01).
- [add-recent-files] e2e tests missing from the migration matrix: config.yaml `rules.tasks` search rule (2026-12-01).
- [add-recent-files] new pages reuse sibling layout: config.yaml `rules.design` (2026-12-01).
- [add-local-file-chooser] content referenced by an archive is never opened or fetched without a recorded decision: AGENTS.md "Web apps" (2026-12-01).
- [add-local-file-chooser] + [archive-database-metadata] desktop app as reference for look and behaviour, deviations in design.md: AGENTS.md "Web apps" (2026-12-01).
- [archive-routines-types] smallest fixture per scenario: config.yaml `rules.specs` (2026-12-03).
- [archive-routines-types] lists always sent are required in the OpenAPI description: AGENTS.md "Web apps" (2026-12-03).
- [archive-routines-types] metadata text as siard-api returns it: AGENTS.md "Web apps" (2026-12-03).
- [edit-archive-metadata] tests close open files before their temp folder is removed (Windows): AGENTS.md "Web app tests" (2026-12-14).
- [edit-archive-metadata] scenarios for another tab and a focus reload on pages with unsaved state: config.yaml `rules.specs` (2026-12-14).
- [edit-metadata-page-navigation] requirements added during apply follow `rules.specs`: config.yaml `operations.apply.guidance` (2026-12-15).
