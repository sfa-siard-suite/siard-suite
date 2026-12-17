# Proposal

## Why

The desktop archive browser has a metadata search ("Search in metadata"): it finds a term in the metadata fields of all pages of an archive and opens the page that holds it. The web browse views have no such search yet, so finding a column or a description in a large archive means expanding the tree by hand.

## What Changes

- New endpoint `POST /api/archives/{archiveId}/metadata/search` in the shared backend: searches the archive's metadata in memory for a term and answers one hit per page, in tree order, 100 hits per request from a given `offset`. The request carries the browser's unsaved draft, so drafted values are searched instead of the saved ones.
- Every metadata value is searched once, on the page of the object it belongs to: the database, a schema, table, view, column, type, attribute, routine or parameter. Grids (which have their own filter), records, group pages ("Tables (n)", ...), "Records (n)" and the users, roles and privileges lists are not searched.
- Matching ignores case, also for non-ASCII letters (`änderung` finds `ÄNDERUNG`).
- The browse views show a boolean (a column's or attribute's nullable, a type's instantiable and final) as stored, `true` or `false`, like the desktop, instead of Yes/No in the interface language: archive data is not translated. The search matches these values like any other text.
- The shared browse views get a "Search in metadata" button at the top right of the content pane. It opens a dialog with a search field and a Search button next to it (Enter also searches), the total as "Found on n pages", and a scrolling list that loads 100 hits at a time with "Show more" as its last entry. Each hit shows the page title as the page heading shows it (kind and name, "SIARD file" for the database), the number of matched fields and their names, and in grey the parent objects. Clicking a hit opens its page and closes the dialog. The dialog closes with an × at the top right, Escape or a click outside; it has no bottom button row.
- Deliberate deviations from the desktop (Unicode case matching, each value once, tree order, the two-line hit instead of the full tree path, Search next to the field, no bottom close button) are recorded in design.md and `docs/sad/web-app-differences-from-desktop.md`.
- The database preview's structure-only mode shows the number of records of each table again (the tables overview and the table page), as the desktop's preview does: the preview counts them anyway while loading the structure, and a search hit on a table's number of records must open a page that shows it.
- Known limitation: a save from another tab while the dialog is open can make later "Show more" results repeat or skip hits.

## Capabilities

### New Capabilities
- `archive-metadata-search`: searching an archive's metadata for a term across all pages of the browse views, the search API and its dialog.

### Modified Capabilities
- `archive-browsing`: the requirement "Structure-only mode of the shared browse views" is replaced by "Structure-only mode without records": the mode (database preview) shows the tables' number of records again, as the desktop's preview does; it still hides the "Records (n)" nodes and requests no rows.

## Impact

- `siard-web/backend-core`: new search resource and DTOs, committed `openapi.yaml` (and the local and remote app descriptions that contain it).
- `siard-web/frontend-shared`: search button and dialog in the browse views, typed API client, i18n keys (de, en, fr, it); booleans shown as `true`/`false` on the pages and in the grids, the `archive.boolean` keys removed.
- Both web apps get the search: the local app sends its draft, the remote app (no editing) sends none.
- `siard-web/local/frontend/e2e`: a Playwright test for a search against the packaged app and for the dialog layout at 360 px.
- `docs/sad/web-app-differences-from-desktop.md`: new entries.
- No new dependencies. Runs on Windows, macOS and Linux like the rest of the web apps.
