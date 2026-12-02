## 1. Backend: metadata fields

- [x] 1.1 Add `databaseProduct`, `connection`, `databaseUser` and `lobFolder` (URI as string, `null` when absent) to `ArchiveDto` and map them in `ArchiveResource.archive()` (siard-web/backend-core). Verify: extend `StructureTest` with the sample values and `lobFolder == null`; `./gradlew :siard-web:backend-core:test` passes.
- [x] 1.2 Add a scope test for `GET /api/archives/{archiveId}` from another scope returning 404 without metadata values, if `ScopeIsolationTest` does not cover it yet. Verify: `./gradlew :siard-web:backend-core:test` passes.
- [x] 1.3 Regenerate the committed OpenAPI description with `./gradlew :siard-web:backend-core:openApiUpdate` and the frontend API types. Verify: `./gradlew :siard-web:backend-core:check` and the local app's description check pass.

## 2. Frontend: database entry and metadata view

- [x] 2.1 Add the labels (`archive.metadata.*`) in de/fr/it/en, taken from the desktop's `archiveDetails.label*` translations without "(Optional)". Verify: `keys.test.ts` passes.
- [x] 2.2 Add a read-only `ArchiveMetadataView` (description list, date in the interface language, empty value for `null`) and route it at the browse views' index. Verify: tests for "Metadata is the start page", "Missing values", "Archive no longer open", "Session lost" and "Language" in `ArchiveBrowser.test.tsx`.
- [x] 2.3 Render the database name as the first entry of `StructureTree`, linking to the mount path (`NavLink end`), and remove the `dbName` heading in `ArchiveBrowser.tsx`. Verify: test for "Back to the metadata from a table"; the existing "Switch between tables and views" test still passes.
- [x] 2.4 Run the frontend checks (`npm run lint`, typecheck and `npm test` in `siard-web`) and `./gradlew :siard-web:check`. Verify: all pass.

## 3. Manual check

- [x] 3.1 User step: start `just web-dev`, open an archive and check that the metadata is shown first, that the tree's database entry is marked, and that switching to a table and back works. The agent does not mark this done without the user's report.
