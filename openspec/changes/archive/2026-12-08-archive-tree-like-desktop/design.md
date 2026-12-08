## Context

See proposal.md for the motivation. Current state:

- `StructureTree.tsx` lists the database (a `NavLink`, no icon), then each schema (a link, not foldable), its groups via `TreeGroup` (toggle as `secondaryAction` on the right, ExpandMore/ExpandLess), then users, roles and privileges. Folding state is a `Set` of node addresses below the schema (`useFolding`), seeded with the trail of the loaded page; `Collapse` has `unmountOnExit`, so a collapsed node's children make no requests.
- A table's page (`TableView` in `TableViews.tsx`) shows its kind and name, its description, the number of records, the search and the records grid, at `schemas/:s/tables/:t?page=`.
- The table response's columns are `ColumnDto(index, name, type, nullable, description, lob)`, the view's `ViewColumnDto(position, name, type, cardinality)`.
- Desktop (`TreeBuilder`): root expanded; "Schemas (n)" collapsed; each schema expanded; "Tables (n)" expanded; tables, views and the other groups collapsed (code lines 78, 152, 398; checked by the user on `sample.siard`). JavaFX draws the disclosure arrow left of each item and indents by depth. Only the root has an icon.

## Goals / Non-Goals

**Goals:**
- The same tree structure, starting state and toggle position as the desktop, built on the existing `TreeGroup`, `useFolding` and page building blocks (`PaneTitle`, `MetadataField`, `MetadataGrid`).

**Non-Goals:**
- Keys and constraints; editing.
- Icons on other nodes than the database (the desktop has none).

## Decisions

### Toggle on the left
`TreeGroup` renders the toggle `IconButton` before the name (as the row's first element, not `secondaryAction`), with `ChevronRight` when collapsed and `ExpandMore` when expanded, the closest MUI icons to JavaFX's disclosure arrow. Leaves (`TreeLink`) get the same left space as a toggle, so names at one depth line up. Indentation stays `indent(depth)`, now counted from the database: "Schemas (n)" is depth 1, a schema 2, a group 3, a table 4, "Columns (n)" 5, a column 6. Alternative: MUI X `SimpleTreeView`; rejected, it would replace the tested folding and link handling for no visible gain.

### Tree frame size
Like the desktop's tree (`archive-browser.fxml`: `prefWidth="365"`, `VBox.vgrow="ALWAYS"`), `TreePane` is 365 pixels wide and as tall as the content pane, whatever is expanded; a longer tree scrolls inside it. In a window too narrow for both, tree and page shrink evenly, as the desktop's `HBox` shrinks its children down to their (small) minimum widths: both panes start at 365 pixels (`flex-basis`), the page takes all extra width. CSS shrinks each by its width without padding, so the padded page stays slightly wider (at 360 pixels: 144 against 112). Long names wrap inside the frame (MUI's list text), where the desktop's tree scrolls sideways.

### Title above the browser
The local archive page shows the desktop's title and text of `OpenArchiveBrowser` (`open.siard.archive.preview.title`/`.text`, as `inspect.title`/`inspect.text`) as a level-1 heading and a paragraph above the browse views, in `ArchiveInspectView`: the text belongs to the inspect workflow, not to the shared views, which a remote app may frame differently. As in the desktop, one white card holds the title and text (22 px bold, then 14 px in the secondary text colour), the browser, and a button section below a 2 px grey line (`root.css` `.btn-box`: padding 25/50, buttons 148 × 42 at least, 20 px apart). Its only button is Close; the desktop's Export, Upload and Home do not exist yet.

### Folding state
`useFolding` moves from `SchemaNode` to `StructureTree` and keys nodes by their address below the mount point (`schemas`, `schemas/0`, `schemas/0/tables`, ...). The initial set is the desktop's defaults plus the trail of the loaded page: the database (`""`), `schemas/{s}` and `schemas/{s}/tables` for every schema start expanded, `schemas` only when the page lies below it. A schema's node is then expanded once "Schemas (n)" is opened, as in the desktop. 

### Database node
The database is a foldable node like the desktop's root (JavaFX shows the root's arrow; `TreeBuilder` only starts it expanded): toggle, then MUI `Storage` (stacked servers, the closest to the desktop's `icons/server.png`), then the name, linking to the metadata page. Its folding key is `""`, its page's address below the mount point; it starts expanded. "Schemas (n)", users, roles and privileges are its entries. It shows `dbName`, as the web app did above the tree before, not the file name like the desktop (`OpenArchiveBrowser`): the database name stays the same when the file is renamed; an archive with a placeholder shows it (`sfdboe.siard`: "(...)"). Recorded in `docs/sad/web-app-differences-from-desktop.md`.

### Schemas overview
`SchemasView` at `schemas` (in `SchemaView.tsx`, with the schema page): `useQueries` for each schema of the archive response, the same requests the tree makes, so they come from the cache when the tree is expanded. The grid has a row number, name, description and the lengths of `types`, `tables`, `routines` and `views`. While a schema's request is pending its row shows only name and row; a failing request is reported like the tree's. Alternative: counts in the archive response; rejected, it duplicates the schema response.

### Table page and records page
`TableView` becomes the table form: kind and name, `MetadataFieldGroup` with name, number of records and description (desktop labels `tableContainer.labelTable`, `labelNumberOfRows`, `labelDescTable`), then `SectionTitle` "Columns" and a `MetadataGrid` of position, name and type. The records part (search, paged grid, `?page=`) moves unchanged into `RecordsView` at `schemas/:s/tables/:t/records`, titled "Records" (desktop `tableContainer.title.data`) with the table name and number of records as fields, like the desktop's rows form. "Columns (n)" (`.../tables/:t/columns`) routes to `TableView`, like "Attributes (n)".

### Column page
`ColumnView` in a new `ColumnViews.tsx`: one page for table and view columns (`.../tables/:t/columns/:c`, `.../views/:v/columns/:c`), reading the column from the table or view response (no new request), like `AttributeView` reads from its type. Fields in the desktop's order with `columnDetails.*` labels (English "Column databaseDescription" corrected to "Column description"). The LOB folder is shown as the string the archive stores and never resolved, fetched or linked (AGENTS.md: content an archive refers to is never opened); siard-api's `MetaColumn.getLobFolder()` URI is sent as its string form.

### One column DTO
`ColumnDto(position, name, type, typeSchema, typeName, typeOriginal, nullable, defaultValue, cardinality, lobFolder, mimeType, description, lob)` for tables and views; `ViewColumnDto` goes. `index` goes too: siard-api numbers columns as list place + 1, so `position` is always `index + 1`; like attributes and parameters, the frontend takes the 0-based number (addresses, the records grid's cell index) from the list order. Missing values are `null`, cardinality -1 → `null`. `lob` keeps its meaning (binary large object) for the records grid. The table page's grid, the view page's grid and the records grid's headers read from it. Alternative: a separate column request; rejected, the parent response already has the columns.

### Where the new pieces live
`SchemasView` sits in `SchemaView.tsx` with the schema page; `RecordsView` in `TableViews.tsx` with the tables overview and the table page (the table's family). In the tree, one `ColumnsNode` serves tables and views; `TableNode` and `ViewNode` load their table's or view's response once expanded, like `TypeNode`, so a collapsed tree makes no column requests. The table and view column grids share the header texts `archive.column.header.*` (moved from `archive.view.column.*`).

### Nodes with count 0
"Columns (0)" and "Records (0)" are not shown; a table without columns and records is a leaf. Same rule as attributes and parameters; the desktop shows them.

### Texts
New keys under `archive`: `structure.schemas`, `structure.columns`, `structure.records` ("Schemas ({{count}})", "Columns ({{count}})", "Records ({{count}})"), the schemas overview's columns, the kind `column`, the column page's fields, the records page's title. Values from the desktop (`archive.tree.view.node.*`, `columnDetails.*`, `tableContainer.*`), corrected where wrong. Corrections: English "Column databaseDescription" → "Column description"; the LOB folder label, "Index for external LOB column" in English, French and Italian (a mistranslation of the German "Verzeichnis"), → "Folder …", "Dossier …", "Cartella …"; the records node and title use one word per language (French "Enregistrements" instead of "Données", Italian "Record" instead of "Dati"/"Righe").

### Tests and fixtures
`sample.siard` for tree, table, records and column scenarios; `sql2008_2_1.siard` only for a column with a LOB folder (no smaller fixture has one); `sfdboe.siard`'s three schemas for the schemas overview's filter. The test data's `TSIMPLE` and `TCOMPLEX` get their real column types and positions (through siard-api in the backend test). Expected values are checked through siard-api. The scenario "Toggles on the left, depth by indentation" needs layout, which jsdom lacks, so it is a Playwright test in `local/frontend/e2e/` that opens `sample.siard` like `recent-files.spec.ts` and compares the toggles' and names' x positions.

### Changed test assertions
The new "Schemas (n)" level (collapsed at first), the expanded "Tables (n)" and the records moving to their own page change existing tests. Searched: `frontend-shared/src/**/*.test.tsx`, `local/frontend/src/**/*.test.tsx`, `local/frontend/e2e/` (no archive-browser e2e test), backend tests (unaffected). Each test keeps its other steps and assertions.

`frontend-shared/src/archive/ArchiveBrowser.test.tsx`:

| Test (line) | Before | After |
|---|---|---|
| "browses a table" (103) | expands "Tables (2)", selects `TSIMPLE` | expands "Schemas (1)" and `TSIMPLE`, selects "Records (4)" |
| "requests only the needed page" (121), "search jumps to the match" (150), "shows that the archive is no longer open" (208), "… when a search fails" (225), "reports a lost session to the host app" (244), "shows its labels in German" (260), "offers a download for a LOB cell" (281) | rendered at `/schemas/0/tables/0` | rendered at `/schemas/0/tables/0/records` |
| "goes back to the metadata from a table" (398) | waits for the record `r3` | waits for the heading `Table TSIMPLE` |
| "groups a schema's entries, collapsed" (489) | all four groups collapsed; expands "Tables (2)" | "Schemas (1)" collapsed and no schema; after expanding it, `Tables (2)` expanded, the others collapsed (scenario "Groups of a schema") |
| "expands the group of the shown page" (507) | at `/schemas/0/tables/0`, `TSIMPLE` current | at `.../tables/0/columns/13`, `CINTEGER` current, its ancestors expanded |
| "expands only through the toggle, not by selecting" (549) | from all-collapsed: selects `Types (3)`, expands it, selects `TUDTS` | expands "Schemas (1)", selects `Types (3)` and `TSIMPLE`, both stay collapsed |
| "leaves out empty groups" (576) | the only button is the toggle of `Tables (6)` | after expanding "Schemas (1)", the buttons are the toggles of `Sample Database`, `Schemas (1)`, `HR` and `Tables (6)` |
| "shows that the archive is no longer open when its schema is gone", "reports a lost session instead of the groups" (after 576) | rendered at `/archives/a1` | rendered at `/archives/a1/schemas/0` (a collapsed "Schemas (n)" makes no schema request) |
| "shows the schema with links to its groups" (632) | selects `SampleSchema` from the start; all groups collapsed | expands "Schemas (1)" first; `Tables (2)` expanded, the others collapsed |
| "lists the tables and filters them" (708) | `Tables (2)` still collapsed after selecting it | expands "Schemas (1)" first; `Tables (2)` still expanded |
| "links only the groups the schema has" (666), "lists the views" (740), "shows a view's query and columns" (319), "switches between tables and views from any page" (339), "shows a view's fields and columns" (812), "lists the types and filters them" (980), "shows a type with its attributes" (1008), "shows a type without attributes" (1050), "lists the routines" (1151), "shows a routine with its source and parameters" (1179), "shows a routine without parameters" (1258), "lists users, roles and privileges after the schemas" (1364) | first tree step below a schema from the start | expands "Schemas (1)" first; "switches between tables and views" no longer expands the already expanded `Tables (2)` |
| "shows its labels in German" (260, approved 2026-12-08) | `getByText(/Datensätze/)` | `getByRole("heading", { level: 2, name: "Datensätze" })`: on the records page the word is also in the count label and the tree node |
| "shows the table's description above its rows" (878) | description above the record count and the records grid | replaced by "shows a table's fields and columns" (scenario "Table page"): description, number of records `4` and the columns grid, no records grid |
| "shows that the archive is no longer open instead of the table" (914), "reports a lost session instead of the table" (927) | no description shown | no description and no column shown |

`local/frontend/src/views/ArchiveInspectView.test.tsx`:

| Test (line) | Before | After |
|---|---|---|
| open through the open page (≈66), "the archive's path appears only in the body of the open request" (≈140) | clicks "Show or hide Tables (1)" | clicks "Show or hide Schemas (1)" (`Tables (1)` then starts expanded) |

Added after verification (approved 2026-12-08), only new steps:

| Test | Added |
|---|---|
| "groups a schema's entries, collapsed" | `TCOMPLEX` collapsed; the group toggles in the order Types, Tables, Routines, Views; the `Storage` icon in the `Sample Database` link |
| "shows a column of a table" | after expanding "Columns (25)": 25 column links, `CINTEGER` linking to `.../columns/13` |
| `e2e/archive-tree.spec.ts` | finds the content pane as the region "Content" (`archive.content`) instead of the element after the tree |

Fix after archiving (approved 2026-12-08): the detail pages no longer repeat their heading's name as a field (schema, table, view, column, type, attribute, routine, parameter), and the records page shows "Records" above its table's name instead of a table name field.

| Test | Before | After |
|---|---|---|
| "shows the schema with links to its groups" | `expectSchemaFields()`: name field `SampleSchema` and empty description | no name field; empty description |
| "shows a table's fields and columns" | name field `TSIMPLE` | no name field |
| "names the kind of each detail page in its heading" | the heading of each page | also: no field labelled with the page's name label (scenario "Name only in the heading") |
| "shows a table's records on their own page" | heading `Records`; name field `TSIMPLE` | heading `Records TSIMPLE`; no name field |
| "shows its labels in German" | heading `Datensätze` | heading `Datensätze TSIMPLE` |

## Risks / Trade-offs

- [Bookmarks of a table's records (`.../tables/{t}?page=`) now open the table page] → the records are one click away under "Records (n)"; recorded as BREAKING in the proposal.
- [The tree is deeper; at 360 px the indentation takes width] → indentation of 2 units per level as now; the tree pane scrolls horizontally if needed. Checked in the manual step.
- [The schemas overview makes one request per schema] → the same requests as the tree's, cached; archives have few schemas.
