## 1. Backend: users, roles, privileges

- [x] 1.1 Add `userCount`, `roleCount` and `privilegeCount` to `ArchiveDto` and map them in `ArchiveResource.archive()` (siard-web/backend-core). Verify: extend `StructureTest.metadataOfTheSampleArchive` (2, 0, 1); `./gradlew :siard-web:backend-core:test` passes.
- [x] 1.2 Add `UserDto`, `RoleDto`, `PrivilegeDto` and the endpoints `GET /users`, `/roles`, `/privileges` below `/api/archives/{archiveId}`. Verify: a new `AccessListsTest` covers "Users of the sample archive", "Roles and privileges of an Oracle archive", "Empty list and empty value" and "Unknown archive id"; "Archive of another scope" in `ScopeIsolationTest`; `./gradlew :siard-web:backend-core:test` passes.
- [x] 1.3 Regenerate both OpenAPI descriptions (`./gradlew :siard-web:backend-core:openApiUpdate :siard-web:local:backend:openApiUpdate`) and the frontend API types (`npm run gen:api` in `siard-web/local/frontend`). Verify: `./gradlew :siard-web:backend-core:check` and `:siard-web:local:backend:openApiCheck` pass.

## 2. Frontend: tree entries and tables

- [ ] 2.1 Add the texts (tree labels with count, table titles, column labels) in de/fr/it/en. Verify: `keys.test.ts` passes.
- [ ] 2.2 Add `AccessListView` (title, read-only data grid with client-side rows and the default toolbar quick filter, grid localisation as in `TableView`) and the routes `users`, `roles`, `privileges` in `ArchiveBrowser`. Verify: tests for "Privileges table", "Filter", "Filter with several words", "Filter without match", "Archive no longer open", "Session lost" and "Language" in `ArchiveBrowser.test.tsx`, with mocked `sfdboe.siard` data in `test/archive.tsx`.
- [ ] 2.3 Add the tree entries in `StructureTree` after the schemas, each hidden at count 0. Verify: tests for "Tree entries" and "Empty lists have no entry"; existing tree tests still pass.
- [ ] 2.4 Run `npm run lint`, `npm run typecheck` and `npm test` in `siard-web`, and `./gradlew :siard-web:check`. Verify: all pass.

## 3. Documentation

- [ ] 3.1 Create `docs/sad/web-app-differences-from-desktop.md` (one entry per difference: web app, desktop, reason, change, and whether it applies to all web apps or only the local one) with this change's two differences (roles list, grid quick filter), and link it from section 1.1 of `docs/sad/software-architecture-documentation.md`. Verify: the file exists, both entries are there, the link resolves.

## 4. Manual check

- [ ] 4.1 User step: start `just web-dev`, open `sfdboe.siard` (siard-api test resources), check the three tree entries, the tables and the filter (`pm` leaves 8 privileges). The agent does not mark this done without the user's report.
