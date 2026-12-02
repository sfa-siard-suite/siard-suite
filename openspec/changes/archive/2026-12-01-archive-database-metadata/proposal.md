## Why

The local web app can browse an archive's tables and views, but not its database metadata, which the desktop app shows when the database node of its tree is selected. This is the first step of bringing the desktop app's archive browsing to the web app.

## What Changes

- The structure tree of the shared browse views gets the database name as its first entry, above the schemas. It replaces the plain database name heading above the tree.
- Selecting that entry shows the archive's database metadata, read-only: SIARD format version, database name, database product, connection URL, database user, description, data owner, data origin timespan, archival date, archiver, archiver contact and LOB folder (the fields of the desktop app's metadata form).
- The metadata view is the archive's start page: its address is the browse views' mount point (e.g. `/archives/{archiveId}`), so it is shown right after an archive is opened.
- `GET /api/archives/{archiveId}` additionally returns `databaseProduct`, `connection`, `databaseUser` and `lobFolder`. Additive, not breaking.

Out of scope: editing metadata (the API stays read-only), schema/table/column/user/privilege detail views and every other desktop browsing feature.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `archive-browsing`: the archive metadata response carries four more fields, and the shared browse views get a database entry in the tree and a metadata view as start page.

## Impact

- `siard-web/backend-core`: `ArchiveDtos.ArchiveDto`, `ArchiveResource.archive()`, the committed OpenAPI description (`openapi.yaml`) and its tests.
- `siard-web/frontend-shared`: `ArchiveBrowser.tsx` with its styled panes (`ArchiveBrowser.styles.ts`), `StructureTree.tsx`, `TableView.tsx`, `ViewView.tsx`, the new `ArchiveMetadataView.tsx`, `MetadataField.tsx` and `PaneTitle.tsx`, the theme (`theme.ts`, two desktop border colours), the generated API types, i18n (de/fr/it/en) and tests.
- `siard-web/local`: the generated OpenAPI description picks up the new fields; the archive page uses the full window width and height (`App.tsx`, `ArchiveInspectView.tsx`) and its test checks the tree's database entry (`ArchiveInspectView.test.tsx`).
- No new dependencies. Browser-only UI and plain Java, so no platform-specific behavior on Windows, macOS or Linux.
