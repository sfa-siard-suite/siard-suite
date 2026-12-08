## 1. Backend: column fields

- [x] 1.1 Replace `ColumnDto` and `ViewColumnDto` by one `ColumnDto(position, name, type, typeSchema, typeName, typeOriginal, nullable, defaultValue, cardinality, lobFolder, mimeType, description, lob)` for table and view columns in `ArchiveDtos` and `ArchiveResource` (siard-web/backend-core); missing values `null`, cardinality -1 → `null`, the LOB folder as its stored string. Verify: `StructureTest` covers "Fields of a column", "LOB folder of a column" (`sql2008_2_1.siard`) and the changed view columns in "Metadata of a view"; `./gradlew :siard-web:backend-core:test` passes.
- [x] 1.2 Regenerate both OpenAPI descriptions (`./gradlew :siard-web:backend-core:openApiUpdate :siard-web:local:backend:openApiUpdate`, with `JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR`) and the frontend API types (`npm run gen:api` in `siard-web/local/frontend`); give the test data's `TSIMPLE`, `TCOMPLEX`, `VIEW1` and `VIEW2` their real column fields. Verify: `./gradlew :siard-web:backend-core:check` and `:siard-web:local:backend:openApiCheck` pass; `npm run typecheck` in `siard-web` passes.

## 2. Frontend: tree structure and look

- [x] 2.1 Add the texts (Schemas, Columns and Records nodes, kind `column`, column page fields, schemas overview columns, records page title) in de/fr/it/en from the desktop, corrected where wrong. Verify: `keys.test.ts` passes.
- [x] 2.2 User approval needed: approve the matrix "Changed test assertions" in design.md before the tests are changed. Verify: the user approved it (2026-12-03).
- [x] 2.3 Move the toggle in `TreeGroup` to the left (`ChevronRight`/`ExpandMore`), align leaves with it, give the database the `Storage` icon, add "Schemas (n)", make each schema foldable, and move `useFolding` to `StructureTree` with the desktop's starting state plus the loaded page's trail. Update the tests of the matrix that concern the tree and the local `ArchiveInspectView.test.tsx`. Verify: tests for "Groups of a schema", "Group of the shown page starts expanded" (with a table page until 3.3), "Selecting does not expand", "Collapse and expand", "Empty groups are not shown", "Schema request fails" and "Session lost" (tree); all other tests pass with only the matrix's changes.
- [x] 2.4 Add the Playwright test for "Toggles on the left, depth by indentation" in `siard-web/local/frontend/e2e/`. Verify: `./gradlew :siard-web:local:e2eTest` passes (run as its own command).

## 3. Frontend: pages

- [ ] 3.1 Add the schemas overview at `schemas` (row, name, description, numbers of types, tables, routines, views, filter field). Verify: tests for "Schemas overview", "Filter", "Schema request fails" and "Session lost" (schemas overview).
- [ ] 3.4 Run `npm run lint`, `npm run typecheck` and `npm test` in `siard-web`, and `./gradlew :siard-web:check`. Verify: all pass.

## 4. Documentation

- [ ] 4.1 In `docs/sad/web-app-differences-from-desktop.md` under Archive Browsing: add "Schemas (n) opens a schemas overview" (desktop: the archive metadata again) and "No Columns (0) or Records (0) node", and extend "Types and routines list their attributes and parameters the same way" if its wording about nodes at count 0 needs it. Verify: each entry has web app, desktop, reason, change and applies to.

## 5. Manual check

- [ ] 5.1 User step: start `just web-dev`, open `sample.siard`, `sfdboe.siard` and `sql2008_2_1.siard` (siard-api test resources), compare the tree's starting state, toggles, indentation and icon with the desktop, open a table, its columns, a column and its records, a view's columns, and the schemas overview, also at 360 px width. The agent does not mark this done without the user's report.
