## Context

See proposal.md for the motivation. Current state:

- The schema response (`SchemaDto`) lists tables with `name` and `rows` and views with `name` only. `ViewDto` has `description`, `query` and columns (`ColumnDto`: `index`, `name`, `type`, `nullable`, `description`, `lob`). `query` is the standard query, which no fixture sets; the desktop also shows `queryOriginal`, which every fixture sets.
- In the tree, the schema name is a `ListSubheader`; "Tables (n)" and "Views (n)" are text with a toggle (`TreeGroup` without `to`). "Types (n)" and "Routines (n)" already link to overviews built from `SchemaFields` and `MetadataGrid`.
- `ViewView` shows the standard query and a plain MUI table of column name and type. `TableView` shows the name, the row count, the search and the data grid.
- `PaneTitle` renders the page's level-2 heading; detail pages pass the object's name.
- siard-api: `MetaView.getRows()` and `MetaColumn.getCardinality()` return -1 when the archive does not set them; `MetaView.getQueryOriginal()` and `getQuery()` go through `XU.fromXml` like all metadata text.

## Goals / Non-Goals

**Goals:**
- Reuse the overview and detail building blocks of `archive-routines-types` (`SchemaFields`, `MetadataGrid`, `MetadataField` with `code`, `displayValue`) so the new pages look like the existing ones.

**Non-Goals:**
- Columns (n) nodes, column pages, keys and constraints (follow-up change).
- A separate rows page for tables like the desktop's "Records (n)": the table page keeps its data.

## Decisions

### Schema page instead of the desktop's tables overview
The schema name links to `schemas/:s`, a page with `SchemaFields` and one link per non-empty group (the tree's labels "Types (3)" etc., same order). It uses the schema response the tree already loads, so no new request. Alternative: follow the desktop, where the schema node opens the tables overview; rejected because DBeaver, pgAdmin and SSMS show a schema's own properties and let its folders show their contents, and a schema with only types or routines would open an empty tables grid. Recorded in `docs/sad/web-app-differences-from-desktop.md`.

### Where the new pages live
`SchemaView.tsx` holds the schema page and the `useSchema` request that all schema-level pages share (also the types and routines overviews, which repeated it); each overview sits with its family's pages, like `TypeViews.tsx` and `RoutineViews.tsx`: `TableView.tsx` and `ViewView.tsx` are renamed to `TableViews.tsx` and `ViewViews.tsx` and hold `TablesView` and `ViewsView`, each self-contained like `RoutinesView`; the group order comes from the tree's exported `GROUPS`. The schema page's links are relative to its own address. The schema name in the tree is a link that is marked as current only on the schema page itself, not on the pages below it (`end`), as the database name is marked only on the metadata page.

### `tables` and `views` required in the API description
Like `types` and `routines`, the schema response always sends both lists, so they are marked `@Schema(required = true)` (AGENTS.md); the schema page then needs no fallback.

### Overviews from the schema response
`TableRef` gains `columnCount` (`MetaTable.getMetaColumns()`), `ViewRef` gains `columnCount` and `rows` (`MetaView.getRows()`, -1 → `null`). Like types and routines, the overview needs no extra request. Alternative: a request per table or view for its counts; rejected, it multiplies requests for data the schema read already has. The grids show a 1-based row number like the routines overview (desktop "Row").

### View detail fields
`ViewDto` gains `queryOriginal` and `rows` (-1 → `null`). View columns get their own DTO, `ViewColumnDto(position, name, type, cardinality)`, instead of extending `ColumnDto`: a view has no data, so `lob` means nothing there, and the follow-up column page will need more fields anyway. `position` is siard-api's 1-based position; `cardinality` -1 → `null`, as for attributes. This changes `ViewDto.columns` from `ColumnDto` to `ViewColumnDto`; the only client is `ViewView`, which this change rewrites, so the generated types and both apps ship together.

### Queries as code blocks
Original and standard query use `MetadataField` with `code`, like a routine's source: SQL can be long and keep line breaks. The desktop shows one-line fields; same reasoning as the routine source difference, which this entry in the differences document extends to queries.

### View page layout
`ViewView` becomes a detail page like `RoutineView`: `MetadataFieldGroup` with the five fields, then a `SectionTitle` and a `MetadataGrid` of the columns. The plain MUI table goes.

### Table description
`TableView` shows a `MetadataField` "Description of the table" (desktop `tableContainer.labelDescTable`) between the title and the row count. The table response already has `description`; no backend change.

### Number of attributes in the types overview
The types grid gets a last column "Attributes" from `TypeRef.attributeCount`, which the tree already uses for "Attributes (n)"; no backend change. Header text like the routines overview's "Parameters" column. Last, so the desktop's columns keep their order, as in the routines overview. Recorded in the differences document: the desktop's types overview has no count.

### Kind caption inside the heading
`PaneTitle` gets an optional `kind` prop and renders it as a block `<span>` (caption style) inside the `h2`, before the name. The heading's accessible name is then "Table TSIMPLE", and the caption cannot drift away from its title. Alternative: a separate element above the heading; rejected, a screen reader would announce the kind as unrelated text. Overviews pass no `kind`.

### Texts
New keys under `archive`: kind captions (schema, table, view, type, attribute, routine, parameter), tables and views overview titles and column headers, view fields, table description. Values from the desktop's `messages_*.properties` (`tableContainer.title.*`, `tableContainer.table.header.*`, `details.view.*`, `tableContainer.labelDescTable`), except where the desktop's text is in the wrong language or wrong: German `tableContainer.title.table` is "Table" → "Tabelle", German `details.view.*` are English → German, Italian `tableContainer.title.view` is "Visualizza" (a verb) → "Vista". These are translation fixes, not behaviour, so they are not added to the differences document.

### Tests and fixtures
Backend tests on `sample.siard`; the missing view row count uses a `CraftedArchive` variant of `sample.siard` without `VIEW2`'s `<rows>` (no fixture lacks it). Expected values are checked through siard-api, not the raw XML. Frontend tests get `SAMPLE_TABLES` and `SAMPLE_VIEWS` in `test/typesAndRoutines.ts`'s sibling `test/tablesAndViews.ts`, with `sample.siard`'s real counts, queries and columns. The handler's default `VIEW1` (a mock, not sample data) only gains the new fields, so the existing test "View shows its query and columns" keeps its assertions; no test is removed or replaced.

### Changed test assertions
The kind caption changes the accessible name of every detail heading, so seven exact heading assertions in `frontend-shared/src/archive/ArchiveBrowser.test.tsx` change their expected name, the new attributes column changes the types overview's expected column headers, and the view's columns become a grid; each test keeps everything else. Searched: `src/**/*.test.tsx` of both frontends, `local/frontend/e2e/`, backend tests. The other heading assertions are on overviews (`Types`), match with a regular expression (`new RegExp(name)` in "Switch between tables and views") or are outside the archive browser.

| Test (line) | Before | After |
|---|---|---|
| "expands only through the toggle, not by selecting" (583) | `TUDTS` | `Type TUDTS` |
| "shows a type with its attributes" (680) | `TUDTS` | `Type TUDTS` |
| "shows a type without attributes" (719) | `TDISTINCT` | `Type TDISTINCT` |
| "shows an attribute" (739) | `NESTEDROW` | `Attribute NESTEDROW` |
| "shows a routine with its source and parameters" (842) | `compare` | `Routine compare` |
| "shows a parameter" (888) | `s2` | `Parameter s2` |
| "shows a routine without parameters" (930) | `INSERT_ORD_LINE` | `Routine INSERT_ORD_LINE` |
| "lists the types and filters them" (655, column headers) | Name, Category, Instantiable, Final, Base type, Description | the same, then Attributes |
| "shows a view's query and columns" (323, approved 2026-12-03) | `getByRole("table", { name: "Columns" })` | `getByRole("grid", { name: "Columns" })`: the columns are a data grid with a filter |

## Risks / Trade-offs

- [Changing `ViewDto.columns` to a new type breaks an external client of the API] → none exists; the OpenAPI description is regenerated and checked in the same change.
- [The schema page repeats the tree] → it is the only place that shows the schema description without opening an overview.
- [The kind caption makes every heading longer] → it is a small caption on its own line; the name keeps the heading style.
