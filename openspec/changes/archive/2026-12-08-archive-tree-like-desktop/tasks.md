## 1. Backend: column fields

- [x] 1.1 Replace `ColumnDto` and `ViewColumnDto` by one `ColumnDto(position, name, type, typeSchema, typeName, typeOriginal, nullable, defaultValue, cardinality, lobFolder, mimeType, description, lob)` for table and view columns in `ArchiveDtos` and `ArchiveResource` (siard-web/backend-core); missing values `null`, cardinality -1 → `null`, the LOB folder as its stored string. Verify: `StructureTest` covers "Fields of a column", "LOB folder of a column" (`sql2008_2_1.siard`) and the changed view columns in "Metadata of a view"; `./gradlew :siard-web:backend-core:test` passes.
- [x] 1.2 Regenerate both OpenAPI descriptions (`./gradlew :siard-web:backend-core:openApiUpdate :siard-web:local:backend:openApiUpdate`, with `JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR`) and the frontend API types (`npm run gen:api` in `siard-web/local/frontend`); give the test data's `TSIMPLE`, `TCOMPLEX`, `VIEW1` and `VIEW2` their real column fields. Verify: `./gradlew :siard-web:backend-core:check` and `:siard-web:local:backend:openApiCheck` pass; `npm run typecheck` in `siard-web` passes.

## 2. Frontend: tree structure and look

- [x] 2.1 Add the texts (Schemas, Columns and Records nodes, kind `column`, column page fields, schemas overview columns, records page title) in de/fr/it/en from the desktop, corrected where wrong. Verify: `keys.test.ts` passes.
- [x] 2.2 User approval needed: approve the matrix "Changed test assertions" in design.md before the tests are changed. Verify: the user approved it (2026-12-03).
- [x] 2.3 Move the toggle in `TreeGroup` to the left (`ChevronRight`/`ExpandMore`), align leaves with it, give the database the `Storage` icon, add "Schemas (n)", make each schema foldable, and move `useFolding` to `StructureTree` with the desktop's starting state plus the loaded page's trail. Update the tests of the matrix that concern the tree and the local `ArchiveInspectView.test.tsx`. Verify: tests for "Groups of a schema", "Group of the shown page starts expanded" (with a table page until 3.3), "Selecting does not expand", "Collapse and expand", "Empty groups are not shown", "Schema request fails" and "Session lost" (tree); all other tests pass with only the matrix's changes.
- [x] 2.4 Add the Playwright test for "Toggles on the left, depth by indentation" in `siard-web/local/frontend/e2e/`. Verify: `./gradlew :siard-web:local:e2eTest` passes (run as its own command).

## 3. Frontend: pages

- [x] 3.1 Add the schemas overview at `schemas` (row, name, description, numbers of types, tables, routines, views, filter field). Verify: tests for "Schemas overview", "Filter", "Schema request fails" and "Session lost" (schemas overview).
- [x] 3.2 Split the table page: `TableView` shows name, number of records, description and the columns grid; `RecordsView` at `tables/:t/records` takes over the search and the paged records grid; add "Columns (n)" and "Records (n)" below each table (no node at count 0). Update the records tests of the matrix; add to "expands only through the toggle, not by selecting" selecting `TSIMPLE` and that it stays collapsed, and to `e2e/archive-tree.spec.ts` the toggle of `TSIMPLE` and the row `Columns (25)` (both need table nodes). Verify: tests for "Table page", "Columns node", "Table without a description", "Table request fails", "Session lost" (table), "Records page", "Records request fails", "Session lost" (records), "Browse a table" and the other "Shared browse views" scenarios at the records address.
- [x] 3.3 Add the column page (`ColumnViews.tsx`) for table and view columns, "Columns (n)" below each view and the column leaves in the tree, and the kind `Column`. Verify: tests for "Column of a table", "Column with a LOB folder", "Column of a view", "Column request fails", "Session lost" (column), "Kind in the heading" (with `Column CINTEGER`), "Overview without a kind" (with `Records`) and "Group of the shown page starts expanded" (at the column's address).
- [x] 3.4 Run `npm run lint`, `npm run typecheck` and `npm test` in `siard-web`, and `./gradlew :siard-web:check`. Verify: all pass.

- [x] 3.5 Give the tree's frame the desktop's fixed size: `TreePane` 365 pixels wide and as tall as the content pane; in narrow windows tree and page shrink evenly. Verify: `e2e/archive-tree.spec.ts` covers "Tree frame of a fixed size" and "Narrow window"; `./gradlew :siard-web:local:e2eTest` passes.

- [x] 3.6 Show the desktop's title "Data" and its hint above the browse views in `ArchiveInspectView`, in one white card with the browser and a button section holding Close, as in the desktop (texts `inspect.title`, `inspect.text` in de/fr/it/en from the desktop). Verify: `ArchiveInspectView.test.tsx` covers "Title and hint"; `npm test` in `siard-web` passes.

## 4. Documentation

- [x] 4.1 In `docs/sad/web-app-differences-from-desktop.md` under Archive Browsing: add "Schemas (n) opens a schemas overview" (desktop: the archive metadata again) and "No Columns (0) or Records (0) node", and extend "Types and routines list their attributes and parameters the same way" if its wording about nodes at count 0 needs it. Verify: each entry has web app, desktop, reason, change and applies to.

## 5. Manual check

- [x] 5.1 User step: start `just web-dev`, open `sample.siard`, `sfdboe.siard` and `sql2008_2_1.siard` (siard-api test resources), compare the tree's starting state, toggles, indentation and icon with the desktop, open a table, its columns, a column and its records, a view's columns, and the schemas overview, also at 360 px width. The agent does not mark this done without the user's report.
