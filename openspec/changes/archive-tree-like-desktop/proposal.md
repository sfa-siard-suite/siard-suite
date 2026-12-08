## Why

The web app's structure tree looks and behaves differently from the desktop's: the toggles sit on the right, depth is hard to see, the "Schemas (n)" level is missing, and a table or view has no "Columns (n)" and "Records (n)" nodes. A table's page shows its records, while the desktop shows its metadata and columns there and the records one level below. Users switching between the apps should find the same tree.

## What Changes

- **Tree look:** every foldable node has its toggle on the left (pointing right when collapsed, down when expanded), and depth is shown by indentation, like the desktop's tree. The top node keeps the database name and gets a database icon (MUI `Storage`).
- **"Schemas (n)":** a new node between the top node and the schemas, as in the desktop. It opens a schemas overview: a grid of row, schema name, description and the numbers of types, tables, routines and views, with a filter field. The desktop opens the archive metadata again there.
- **Starting state, as in the desktop (checked on `sample.siard`):** the top node is expanded, "Schemas (n)" collapsed; each schema is foldable and expanded, "Tables (n)" expanded, "Types (n)", "Routines (n)" and "Views (n)" collapsed; tables and views collapsed. When the tree first loads on an address, the nodes above that page still start expanded.
- **Table page, like the desktop's table form:** the table's name, number of records and description, and a grid of its columns (position, name, type) with a filter field.
- **Below each table:** "Columns (n)" opens the table page and lists the columns; each column opens a column page. "Records (n)" opens the records page: the table's name and number of records, the search and the records grid paged on the server (what the table page shows today). **BREAKING** for bookmarks: a table's records move from `.../tables/{t}` to `.../tables/{t}/records`.
- **Below each view:** "Columns (n)" opens the view page and lists the columns; each column opens the column page. Views have no records.
- **Column page, like the desktop's column form:** name, position, LOB folder, MIME type, SQL type, UDT schema, UDT name, original type, allows null, default value, cardinality, description. The LOB folder is shown as text only, as the archive stores it, and never opened.
- Nodes with count 0 ("Columns (0)", "Records (0)") are not shown, as for attributes and parameters.
- API: the columns of `GET .../tables/{t}` and `GET .../views/{v}` carry all column-form fields (`position`, `typeSchema`, `typeName`, `typeOriginal`, `defaultValue`, `cardinality`, `lobFolder`, `mimeType`), with one column type for tables and views (**BREAKING** for the view columns' type name; the web apps are the only clients and ship with it).

Out of scope: keys and constraints; editing.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `archive-browsing`: the column fields of table and view responses; the tree's levels, look and starting state; the schemas overview; the table page, records page and column page; the kind of the column page.
- `local-web-archive-inspection`: the desktop's title "Data" and its hint above the browse views.

## Impact

- `siard-web/backend-core`: `ArchiveDtos` (one column DTO), `ArchiveResource` (table and view columns), the committed OpenAPI description and tests.
- `siard-web/local`: its generated OpenAPI description; `ArchiveInspectView.test.tsx`, whose tree steps change.
- `siard-web/frontend-shared`: `StructureTree.tsx`, `TreeGroup.tsx`, `ArchiveBrowser.tsx` (routes), `TableViews.tsx` (table page, records page), `ViewViews.tsx`, a new column page and schemas overview, i18n (de/fr/it/en), the generated API types, tests and their data.
- `docs/sad/web-app-differences-from-desktop.md`: this change's differences.
- No new dependencies. Browser UI and plain Java, so no platform-specific behaviour on Windows, macOS or Linux.
