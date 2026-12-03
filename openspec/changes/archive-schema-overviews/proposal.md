## Why

In the web app's archive browser, "Tables (n)" and "Views (n)" are plain text, the schema name opens nothing, and a view page shows no query (it reads only the standard query, which no test archive sets, and not the original query, which every one sets) and two columns. The desktop shows an overview for tables and views, every metadata field of a view, and a table's description. A detail page's heading also does not say what kind of object it is.

## What Changes

- **Schema page:** the schema name in the tree becomes a link to a schema page. The page shows the name and description and a summary: one line per non-empty group (Types, Tables, Routines, Views, in tree order) with its count, linking to its overview. The desktop opens the tables overview here instead; the web app follows common database tools (DBeaver, pgAdmin, SSMS), where a schema shows its own properties and its folders show their contents.
- **Tables overview:** "Tables (n)" opens the schema name and description and a grid of its tables: row, table name, number of columns, number of rows (desktop: schema overview).
- **Views overview:** "Views (n)" opens the schema name and description and a grid of its views: row, view name, number of columns, number of rows (desktop: views overview). The number of rows comes from the view's metadata.
- **View page:** fields name, original query, standard query, number of records, description, and a grid of its columns (position, name, type, cardinality), like the desktop's view form. It loads with the view request. Views have no rows in an archive, so the page has no paged data.
- **Table page:** the table's description is shown above the data grid. The rest of the page is unchanged; the desktop splits it into a table form and a "Records (n)" page.
- **Types overview:** a last column "Attributes" shows each type's number of attributes, like the routines overview's "Parameters" column. The desktop's types overview has no such column.
- **Kind label:** every detail page (schema, table, view, type, attribute, routine, parameter) shows a small caption naming the kind ("Table", "View", ...) above the name heading.
- All new grids have a filter field, like the users and types lists. Missing values are shown empty.
- API (the web apps are the only clients and ship with it):
  - `GET /api/archives/{archiveId}/schemas/{s}`: each table gains `columnCount`; each view gains `columnCount` and `rows`.
  - `GET /api/archives/{archiveId}/schemas/{s}/views/{v}`: gains `queryOriginal` and `rows`; its columns become `position`, `name`, `type` and `cardinality` (**BREAKING** for view columns: `index`, `nullable`, `description` and `lob` are dropped; a view has no data, so `lob` means nothing there, and the column page of the follow-up change will bring the rest).

Out of scope (follow-up change): "Columns (n)" nodes, column pages, keys and constraints.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `archive-browsing`: the schema and view responses carry the new fields; the tree's schema, "Tables (n)" and "Views (n)" entries open pages; the view and table pages show more metadata; detail pages show their kind; the types overview shows each type's number of attributes.

## Impact

- `siard-web/backend-core`: `ArchiveDtos`, `ArchiveResource` (schema and view responses), the committed OpenAPI description and tests.
- `siard-web/local`: its generated OpenAPI description picks up the new fields; the local frontend's fake schema gains the new fields.
- `siard-web/frontend-shared`: `StructureTree.tsx` (links), `ArchiveBrowser.tsx` (routes), the new schema page (`SchemaView.tsx`), `TableViews.tsx` and `ViewViews.tsx` (renamed from `TableView.tsx` and `ViewView.tsx`; each with its overview and its page), `PaneTitle.tsx` (kind label) and every detail page that uses it, i18n (de/fr/it/en), the generated API types, tests and their data.
- `docs/sad/web-app-differences-from-desktop.md`: this change's differences.
- No new dependencies. Browser UI and plain Java, so no platform-specific behaviour on Windows, macOS or Linux.
