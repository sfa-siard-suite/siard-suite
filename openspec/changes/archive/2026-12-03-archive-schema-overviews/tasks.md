## 1. Backend: schema and view fields

- [x] 1.1 Add `columnCount` to `TableRef`, `columnCount` and `rows` (-1 → `null`) to `ViewRef`, and map them in `ArchiveResource.schema()` (siard-web/backend-core). Verify: `StructureTest` covers "Tables of a schema" with the new counts; `./gradlew :siard-web:backend-core:test` passes.
- [x] 1.2 Add `queryOriginal` and `rows` to `ViewDto` and the new `ViewColumnDto(position, name, type, cardinality)` for its columns (cardinality -1 → `null`). Verify: tests for "Metadata of a view", "View without a row count" (crafted `sample.siard` without `VIEW2`'s `<rows>`) and the view index in "Index out of range"; `ScopeIsolationTest` covers the view request in "Request without a session"; `./gradlew :siard-web:backend-core:test` passes.
- [x] 1.3 Regenerate both OpenAPI descriptions (`./gradlew :siard-web:backend-core:openApiUpdate :siard-web:local:backend:openApiUpdate`, with `JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR`) and the frontend API types (`npm run gen:api` in `siard-web/local/frontend`), and add the new fields to the test fakes (`test/archive.tsx`, the local frontend's fake schema). Verify: `./gradlew :siard-web:backend-core:check` and `:siard-web:local:backend:openApiCheck` pass; `npm run typecheck` in `siard-web` passes.

## 2. Frontend: kind caption

- [x] 2.1 Add the kind texts (schema, table, view, type, attribute, routine, parameter) in de/fr/it/en and the `kind` prop of `PaneTitle` (caption inside the `h2`); pass it from the type, attribute, routine and parameter pages. Verify: `keys.test.ts` passes; the seven heading assertions in the matrix of design.md fail until task 2.2.
- [x] 2.2 Update the seven heading assertions listed in design.md "Changed test assertions" to the names with the kind (matrix approved by the user on 2026-12-03). Verify: those tests pass with only that line changed.

## 3. Frontend: schema page and overviews

- [x] 3.1 Add the texts of the schema page, the tables and views overviews (desktop labels: Row, Table name, View name, Columns, Records) in de/fr/it/en and `test/tablesAndViews.ts` with `sample.siard`'s tables and views. Verify: `keys.test.ts` passes.
- [x] 3.2 Make the schema name in `StructureTree` a link to `schemas/:s` and add the schema page (kind caption, `SchemaFields`, group links in tree order). Verify: tests for "Schema page", "Schema with only tables", "Schema request fails" and "Session lost" (schema page) in `ArchiveBrowser.test.tsx`; all existing tree tests pass unchanged.
- [x] 3.3 Link "Tables (n)" and "Views (n)" to `schemas/:s/tables` and `schemas/:s/views` and add both overviews (`SchemaFields`, `MetadataGrid` with row number, counts, empty when `null`). Verify: tests for "Tables overview", "Views overview", "View without a row count", "Schema request fails" and "Session lost" (overviews), and "Overview without a kind".

- [x] 3.4 Add the column "Attributes" (number of attributes, last) to the types overview, with its text in de/fr/it/en, and update the column headers expected by "lists the types and filters them" as in design.md's matrix. Verify: the test for "Types overview" checks the headers and the counts 0, 3 and 2.

## 4. Frontend: view and table pages

- [x] 4.1 Rewrite `ViewView` (`ViewViews.tsx`) as a detail page: kind caption, fields name, original query and standard query (code blocks), number of records, description, and a `MetadataGrid` of the columns (position, name, type, cardinality). Verify: tests for "View page", "Column without an SQL type", "View request fails" and "Session lost" (view page); "View shows its query and columns" passes unchanged.
- [x] 4.2 Show the table's description field and the kind caption in `TableView` (`TableViews.tsx`). Verify: tests for "Table with a description", "Table without a description", "Table request fails", "Session lost" (table), "Kind in the heading", "Language" and "Page request fails"/"Session lost" (kind); "Switch between tables and views" passes unchanged.
- [x] 4.3 Run `npm run lint`, `npm run typecheck` and `npm test` in `siard-web`, and `./gradlew :siard-web:check`. Verify: all pass.

## 5. Documentation

- [x] 5.1 In `docs/sad/web-app-differences-from-desktop.md` under Archive Browsing: add "The schema opens its own page" (schema page instead of the tables overview, with reason) "The types overview shows the number of attributes" and "A detail page's heading names its kind and the object", and extend the source-and-body entry to a view's queries. Verify: the entries have web app, desktop, reason, change and applies to.

## 6. Manual check

- [x] 6.1 User step: start `just web-dev`, open `sample.siard` and `sfdboe.siard` (siard-api test resources), check the schema page, the tables and views overviews with filter, `VIEW2` and an `sfdboe` view with cardinality, a table's description and the kind captions, and compare with the desktop. The agent does not mark this done without the user's report.
