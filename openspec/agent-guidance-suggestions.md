## Harness Suggestions

Suggestion: [add-local-web-database-preview] in AGENTS.md
Reason: A web form must take its required fields and validators from the desktop form (`Validator.*` in the FXML presenter), not only its layout. The details form left the password optional although the desktop requires it; an empty password then reached the driver and showed as "No database answers at this host and port".

Suggestion: [add-local-web-database-preview] in openspec/config.yaml
Reason: Add to `rules.design`: when a design holds a JDBC connection open beyond the request that opened it, state its transaction state and the locks it keeps. The preview kept the metadata load's transaction open (autocommit off, `COUNT(*)` on every table) for up to 30 minutes; only the review found the table locks.

Suggestion: [add-local-web-database-preview] in openspec/config.yaml
Reason: Add to `rules.specs`: a page with several states (loading, failure, content) states its width and frame per state, with an e2e scenario for each. The preview step's full width was specified for the route, so the loading and failure screens were wider than the other steps until the user noticed it.

Suggestion: [add-local-web-language-switcher] in AGENTS.md
Reason: The "Web app tests" note names only `cdn.playwright.dev` for the first `e2eTest`, but the browser download also needed `playwright.download.prss.microsoft.com` and `storage.googleapis.com`; the run failed twice before all three hosts were allowed.

Suggestion: [add-local-web-language-switcher] in AGENTS.md
Reason: Add to "Web apps": user settings of the local app are stored by the agent (its SQLite database), never in browser storage, because the agent's random port changes the origin on every launch. This had to be worked out again while exploring, and an earlier decision (D12 of add-local-web-app-setup) had used the same fact to not store the language at all.

Suggestion: [add-local-web-language-switcher] in AGENTS.md
Reason: Add to "Web app tests": the local frontend has no `@testing-library/user-event`; tests use `fireEvent` and wait for the result (`findBy…`, `waitFor`). The first menu test imported `user-event` and failed to load.

Suggestion: [add-local-web-log-file] in AGENTS.md
Reason: Add to "Web app tests": a test that puts a file path into a request URL encodes it (`URLEncoder`), most of all with RestAssured's `urlEncodingEnabled(false)`. `LogResourceTest` passed on Linux (`/tmp/...`) but failed on the Windows CI with `URISyntaxException`, because a Windows path has a drive letter and backslashes.

Suggestion: [add-local-web-log-file] in AGENTS.md
Reason: Add to "Web app tests": the frontend's `src/api/schema.d.ts` is generated and gitignored, so after a rebase or pull that changes `openapi.yaml` it is out of date; run `npm run gen:api` (or `openapi-typescript ../openapi.yaml -o src/api/schema.d.ts`) before `tsc`. After the rebase onto main, `tsc` reported missing `/api/log` types that were only stale generated code.

## Processed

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
