## Harness Suggestions

Suggestion: [add-local-web-database-preview] in AGENTS.md
Reason: A web form must take its required fields and validators from the desktop form (`Validator.*` in the FXML presenter), not only its layout. The details form left the password optional although the desktop requires it; an empty password then reached the driver and showed as "No database answers at this host and port".

Suggestion: [add-local-web-database-preview] in openspec/config.yaml
Reason: Add to `rules.design`: when a design holds a JDBC connection open beyond the request that opened it, state its transaction state and the locks it keeps. The preview kept the metadata load's transaction open (autocommit off, `COUNT(*)` on every table) for up to 30 minutes; only the review found the table locks.

Suggestion: [add-local-web-database-preview] in openspec/config.yaml
Reason: Add to `rules.specs`: a page with several states (loading, failure, content) states its width and frame per state, with an e2e scenario for each. The preview step's full width was specified for the route, so the loading and failure screens were wider than the other steps until the user noticed it.

## Processed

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
