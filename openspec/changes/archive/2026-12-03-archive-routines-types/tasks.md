## 1. Backend: types and routines

- [x] 1.1 Add `TypeRef` and `RoutineRef` (overview fields, `attributeCount`, `parameterCount`) to `SchemaDto` and map them in `ArchiveResource.schema()` (siard-web/backend-core). Verify: `StructureTest` covers "Types and routines of a schema" and "Schema without types and routines"; "Tables of a schema" still passes; `./gradlew :siard-web:backend-core:test` passes.
- [x] 1.2 Add `TypeDto`/`AttributeDto`, `RoutineDto`/`ParameterDto` and the endpoints `GET .../schemas/{s}/types/{t}` and `.../schemas/{s}/routines/{r}`. Verify: a new `TypesRoutinesTest` covers "Attributes of a type", "Attribute of a user-defined type", "Routine with source and parameters" and "Index out of range"; "Archive of another scope" in `ScopeIsolationTest`; `./gradlew :siard-web:backend-core:test` passes.
- [x] 1.3 Regenerate both OpenAPI descriptions (`./gradlew :siard-web:backend-core:openApiUpdate :siard-web:local:backend:openApiUpdate`, with `JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR`) and the frontend API types (`npm run gen:api` in `siard-web/local/frontend`). Verify: `./gradlew :siard-web:backend-core:check` and `:siard-web:local:backend:openApiCheck` pass.

## 2. Frontend: groups in the tree

- [x] 2.1 Add the texts for groups, overviews, pages and fields in de/fr/it/en (desktop labels, misspellings corrected; Yes/No). Verify: `keys.test.ts` passes.
- [x] 2.2 Group each schema's entries in `StructureTree` ("Types (n)", "Tables (n)", "Routines (n)", "Views (n)", hidden at 0, starting collapsed, expanded only by their toggle; on first load the nodes above the shown page expand); types and routines as entries in their groups for now. Verify: tests for "Groups of a schema", "Group of the shown page starts expanded", "Selecting does not expand", "Collapse and expand", "Empty groups are not shown", "Schema request fails" and "Session lost" in `ArchiveBrowser.test.tsx`, with mocked `sample.siard` and `sfdboe.siard` types and routines in the test data; all existing `ArchiveBrowser`, `ArchiveInspectView` and `OpenView` tests pass, those that find a table or view from the start page after expanding its group, with their assertions unchanged.

## 3. Frontend: types and attributes

- [x] 3.1 Extract the data grid with quick filter from `AccessListView` into `MetadataGrid.tsx`; users, roles and privileges use it, each with its `PaneTitle` above. Verify: the existing users, roles and privileges tests pass unchanged.
- [x] 3.2 Add the types overview, the type page (fields + attributes table), the attribute page, the routes and, in the tree, each type with "Attributes (n)" and its attributes (collapsed, expanded only by their toggle, details loaded on expand). Verify: tests for "Types overview", "Type page and its attributes", "Type without attributes", "Attribute page", "Type request fails", "Session lost" and "Language" (types).

## 4. Frontend: routines and parameters

- [x] 4.1 Add the routines overview, the routine page (fields, source and body in a multi-line read-only block, parameters table), the parameter page, the routes and, in the tree, each routine with "Parameters (n)" and its parameters. Verify: tests for "Routines overview", "Routine page with source", "Parameter page", "Routine without parameters", "Routine request fails", "Session lost" and "Language" (routines).
- [x] 4.2 Run `npm run lint`, `npm run typecheck` and `npm test` in `siard-web`, and `./gradlew :siard-web:check`. Verify: all pass.

## 5. Documentation

- [x] 5.1 Add the two differences (attributes and parameters listed the same way, including no "Parameters (0)" node; source and body in full on several lines) to `docs/sad/web-app-differences-from-desktop.md` under Archive Browsing, and a new short section "Bug Fixes" with the cardinality shown empty instead of `-1` on the parameter page. Verify: the three entries are there with web app, desktop, reason, change and applies to.

## 6. Manual check

- [x] 6.1 User step: start `just web-dev`, open `sample.siard` and `sfdboe.siard` (siard-api test resources), check the groups, folding, the types and routines overviews with filter, `CUST_ADDRESS_TYP` with its attributes, `compare` with its source and parameters, and compare with the desktop. The agent does not mark this done without the user's report.
