## MODIFIED Requirements

### Requirement: Schema, table and view structure

The API SHALL expose by zero-based `index`: a schema with its tables (`name`, `rows`, `columnCount`), views (`name`, `columnCount`, `rows`), types and routines with their overview fields; a table with its description, row count and columns; and a view with its description, `query`, `queryOriginal`, `rows` and columns. Table and view columns carry the column-form fields. A count, cardinality or other value the archive does not set is `null`.

#### Scenario: Tables of a schema
- **GIVEN** `sample.siard` is open
- **WHEN** `GET /api/archives/{archiveId}/schemas/0` is requested
- **THEN** `tables` lists `TSIMPLE` with `rows` 4 and `columnCount` 25, and `TCOMPLEX` with `rows` 2 and `columnCount` 5
- **AND** `views` lists `VIEW1` with `columnCount` 3 and `rows` 0, and `VIEW2` with `columnCount` 2 and `rows` 0

#### Scenario: Types and routines of a schema
- **GIVEN** `sample.siard` is open
- **WHEN** `GET /api/archives/{archiveId}/schemas/0` is requested
- **THEN** `types` lists `TDISTINCT` (category `distinct`, base `INTEGER`, `attributeCount` 0), `TUDTS` (category `udt`, base `null`, `attributeCount` 3) and `TUDTC` (`attributeCount` 2), each with `instantiable` and `final` true
- **AND** `routines` lists `digest` (`parameterCount` 1, `returnType` `null`) and `compare` (`parameterCount` 2, `returnType` `INTEGER`), each with `specificName` equal to its name

#### Scenario: Schema without types and routines
- **GIVEN** `sfdboe.siard` is open, whose schema `HR` (index 0) has neither types nor routines
- **WHEN** `GET /api/archives/{archiveId}/schemas/0` is requested
- **THEN** the response status is 200 and `types` and `routines` are empty lists

#### Scenario: Columns of a table
- **GIVEN** `sample.siard` is open
- **WHEN** `GET /api/archives/{archiveId}/schemas/0/tables/0` is requested
- **THEN** `rows` is 4 and `columns` equals the column names, in order, of the archive's `TSIMPLE` metadata
- **AND** every column has a non-empty `type` and a boolean `nullable`

#### Scenario: Metadata of a view
- **GIVEN** `sample.siard` is open
- **WHEN** `GET /api/archives/{archiveId}/schemas/0/views/1` is requested
- **THEN** the response is `VIEW2` with `queryOriginal` `SELECT COL1, COL2 FROM SOMETABLE`, `query` `null`, `rows` 0 and description `Projection of SOMETABLE`
- **AND** `columns` are `ID` (`position` 1, `type` `INTEGER`) and `NAME` (`position` 2, `type` `VARCHAR(256)`), each with `cardinality` `null`

#### Scenario: Fields of a column
- **GIVEN** `sample.siard` is open
- **WHEN** `GET /api/archives/{archiveId}/schemas/0/tables/0` and `.../schemas/0/tables/1` are requested
- **THEN** the column `CINTEGER` of `TSIMPLE` has `position` 14, `type` `INTEGER`, `nullable` false and `cardinality` `null`
- **AND** the column `CARRAY` of `TCOMPLEX` has `position` 4, `type` `VARCHAR(256)` and `cardinality` 4
- **AND** every column has the fields `position`, `name`, `type`, `typeSchema`, `typeName`, `typeOriginal`, `nullable`, `defaultValue`, `cardinality`, `lobFolder`, `mimeType`, `description` and `lob`

#### Scenario: LOB folder of a column
- **GIVEN** `sql2008_2_1.siard` is open, whose column `CCLOB` of `TESTSCHEMA.TESTSIMPLETABLE` stores the LOB folder `../lobs/`
- **WHEN** `GET /api/archives/{archiveId}/schemas/0/tables/0` is requested
- **THEN** that column has `lobFolder` `../lobs/` and every other column of the table has `lobFolder` `null`
- **AND** no file or folder outside the archive is read

#### Scenario: View without a row count
- **GIVEN** a crafted variant of `sample.siard` whose `VIEW2` has no `rows` element is open
- **WHEN** `GET /api/archives/{archiveId}/schemas/0` and `.../schemas/0/views/1` are requested
- **THEN** both responses have status 200 and give `VIEW2` the `rows` `null`

#### Scenario: Index out of range
- **GIVEN** `sample.siard` is open
- **WHEN** `GET /api/archives/{archiveId}/schemas/7` or `.../schemas/0/tables/99` or `.../schemas/0/views/9` or `.../schemas/-1` is requested
- **THEN** each response status is 404 with content type `application/problem+json`

#### Scenario: Request without a session
- **GIVEN** `sample.siard` is open in a scope
- **WHEN** `GET /api/archives/{archiveId}/schemas/0` or `.../schemas/0/views/1` is requested without a valid session
- **THEN** each response status is 401 and the body contains none of the names `SampleSchema`, `TSIMPLE`, `TUDTS` and `VIEW2`

#### Scenario: Names are data, never paths
- **GIVEN** a schema or table whose name contains `../` or a path separator
- **WHEN** its structure is requested by index
- **THEN** the name is returned verbatim as JSON text
- **AND** no filesystem access outside the archive occurs

### Requirement: Shared browse views

The shared frontend package SHALL provide archive browse views that, given an `archiveId`, show the archive's structure as a tree of schemas, tables and views, a table's records in a grid paged on the server (100 rows per page), a search field that jumps to the next match, and a download action for large-object cells. All texts SHALL exist in German, French, Italian and English.

#### Scenario: Browse a table
- **GIVEN** an app mounts the browse views for `sample.siard` with a mocked API of its fixture data
- **WHEN** the user expands `TSIMPLE` in the tree and selects its `Records (4)`
- **THEN** the grid shows 4 rows and the column headers of `TSIMPLE`
- **AND** the number of records `4` is shown

#### Scenario: Paging requests only the needed page
- **GIVEN** the records of a table of 16049 rows are shown
- **WHEN** the user goes to the third page
- **THEN** exactly one rows request with `offset=200&limit=100` is made
- **AND** the grid shows rows 200 to 299

#### Scenario: Search jumps to the match
- **GIVEN** a table's records are shown and the API reports a match in row 750
- **WHEN** the user searches and chooses "next"
- **THEN** the page containing row 750 is shown and row 750 is marked
- **AND** when the API answers `found: false, complete: false` the view continues the search from `nextRow` until it is complete

#### Scenario: Archive no longer open
- **GIVEN** a table's records are shown
- **WHEN** a request is answered 404
- **THEN** the views show a message that the archive is not or no longer open and must be opened again
- **AND** no stale rows remain visible

#### Scenario: Session lost
- **GIVEN** a table's records are shown
- **WHEN** a request is answered 401
- **THEN** the views report it to the host app through a callback and show no row data

#### Scenario: LOB cell offers a download
- **GIVEN** the records of a table are shown whose row 0 has a large-object cell of 2048 bytes in column 1
- **WHEN** the grid shows that cell
- **THEN** the cell shows the size and a download link to `/api/archives/{archiveId}/schemas/0/tables/0/rows/0/columns/1/content`

#### Scenario: View shows its query and columns
- **GIVEN** an archive with the view `VIEW1`
- **WHEN** the user selects `VIEW1`
- **THEN** the view's query and the name and type of each of its columns are shown

#### Scenario: Language
- **GIVEN** the interface language is German
- **WHEN** the browse views are shown
- **THEN** their labels are German and none shows a raw translation key

#### Scenario: Switch between tables and views
- **GIVEN** the browse views show a table, a view or a page of rows below the mount point
- **WHEN** the user selects another table or view in the structure tree, repeatedly
- **THEN** each selection shows that table or view
- **AND** every link of the tree points to the same address below the mount point (e.g. `/archives/{archiveId}/schemas/0/tables/1`), wherever the views are

### Requirement: Schema groups in the structure tree

The tree SHALL nest like the desktop's: the database, "Schemas (n)", each schema, its non-empty groups "Types (n)", "Tables (n)", "Routines (n)", "Views (n)", their entries, and "Columns (n)" and "Records (n)" below a table, "Columns (n)" below a view. Toggles sit left, depth is indented. At first the database is expanded, "Schemas (n)", groups but "Tables (n)", tables and views collapsed; selecting never expands; nodes above a directly loaded page start expanded.

#### Scenario: Groups of a schema
- **GIVEN** an app mounts the browse views at `/archives/a1` with a mocked API of `sample.siard`'s data
- **WHEN** the tree is shown
- **THEN** it shows `Sample Database` with the database icon, expanded and foldable, below it `Schemas (1)` collapsed, and no schema
- **AND** when the user expands `Schemas (1)`, it shows `SampleSchema` expanded with `Types (3)`, `Tables (2)`, `Routines (2)` and `Views (2)` in this order, `Tables (2)` expanded with the links `TSIMPLE` (to `/archives/a1/schemas/0/tables/0`) and `TCOMPLEX` collapsed, and the other groups collapsed

#### Scenario: Toggles on the left, depth by indentation
- **GIVEN** the tree of `sample.siard` is shown with `Schemas (1)` and `TSIMPLE` expanded
- **WHEN** the rows of `Schemas (1)`, `SampleSchema`, `Tables (2)`, `TSIMPLE` and `Columns (25)` are compared
- **THEN** each row's toggle is left of its name
- **AND** each row's name starts further right than the name of the row above it

#### Scenario: Tree frame of a fixed size
- **GIVEN** the tree of `sample.siard` is shown at 1280 × 800 pixels with `Schemas (1)` expanded
- **WHEN** `TSIMPLE` is expanded
- **THEN** the tree's frame keeps its width of 365 pixels and its height
- **AND** the frame is as tall as the content pane

#### Scenario: Narrow window
- **GIVEN** `sample.siard` is open in a window 360 pixels wide
- **WHEN** the tree and the page are shown
- **THEN** both are shown, and the page is at least as wide as the tree
- **AND** the page ends within the window

#### Scenario: Group of the shown page starts expanded
- **GIVEN** an app mounts the browse views at `/archives/a1/schemas/0/tables/0/columns/13` with a mocked API of `sample.siard`'s data
- **WHEN** the tree is shown
- **THEN** `Schemas (1)`, `SampleSchema`, `Tables (2)`, `TSIMPLE` and its `Columns (25)` are expanded and `CINTEGER` is marked as the current page
- **AND** `Types (3)`, `Routines (2)`, `Views (2)` and `TCOMPLEX` are collapsed

#### Scenario: Selecting does not expand
- **GIVEN** the tree of `sample.siard` is shown with `Schemas (1)` expanded
- **WHEN** the user selects `Types (3)`, then `TSIMPLE`
- **THEN** the types overview and then the page of `TSIMPLE` are shown
- **AND** `Types (3)` and `TSIMPLE` are still collapsed

#### Scenario: Collapse and expand
- **GIVEN** the tree of `sample.siard` is shown with `Tables (2)` expanded
- **WHEN** the user collapses `Tables (2)`
- **THEN** the links `TSIMPLE` and `TCOMPLEX` are no longer shown and the group's toggle reports collapsed
- **AND** when the user expands it again, both links are shown

#### Scenario: Empty groups are not shown
- **GIVEN** the mocked schema `HR` of `sfdboe.siard` has 6 tables without columns or records, and no types, routines or views
- **WHEN** the user expands `Schemas (1)`
- **THEN** below `HR` it shows only the group `Tables (6)`, and its tables have neither a toggle nor a `Columns` or `Records` entry

#### Scenario: Schema request fails
- **GIVEN** the browse views are mounted at `/archives/a1/schemas/0`
- **WHEN** the request for schema 0 is answered 404
- **THEN** the views show the message that the archive is not or no longer open and no group of that schema is shown

#### Scenario: Session lost
- **GIVEN** the browse views are mounted at `/archives/a1/schemas/0` with a host callback for a lost session
- **WHEN** the request for schema 0 is answered 401
- **THEN** the callback is called once and no group of that schema is shown

### Requirement: Kind of a detail page

The page of a schema, table, view, column, type, attribute, routine or parameter SHALL name its kind in its heading: a caption with the kind above the name, read together as one heading (for example `Table TSIMPLE`), in the interface language. Overview pages and the records page SHALL keep their title without a kind caption.

#### Scenario: Kind in the heading
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user opens, one after the other, `SampleSchema`, `TSIMPLE`, its column `CINTEGER`, `VIEW2`, `TUDTS`, its attribute `SOUND`, `compare` and its parameter `s1`
- **THEN** the level-2 heading is, in turn, `Schema SampleSchema`, `Table TSIMPLE`, `Column CINTEGER`, `View VIEW2`, `Type TUDTS`, `Attribute SOUND`, `Routine compare` and `Parameter s1`

#### Scenario: Overview without a kind
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user selects `Tables (2)`, then `Records (4)` below `TSIMPLE`
- **THEN** the level-2 heading is `Tables`, then `Records`

#### Scenario: Language
- **GIVEN** the interface language is German
- **WHEN** the user opens `TSIMPLE`
- **THEN** the level-2 heading is `Tabelle TSIMPLE` and no label shows a raw translation key

#### Scenario: Page request fails
- **GIVEN** the browse views are mounted at the address of `TSIMPLE`
- **WHEN** the table request is answered 404
- **THEN** the views show the message that the archive is not or no longer open and no heading with the caption `Table` is shown

#### Scenario: Session lost
- **GIVEN** the browse views are mounted at the address of `TSIMPLE` with a host callback for a lost session
- **WHEN** the table request is answered 401
- **THEN** the callback is called once and no heading with the caption `Table` is shown

## ADDED Requirements

### Requirement: Schemas overview

"Schemas (n)" SHALL open a read-only grid of the archive's schemas with the filter field of the other metadata grids: row, schema name, description and the numbers of types, tables, routines and views. Selecting it SHALL not expand it.

#### Scenario: Schemas overview
- **GIVEN** an app mounts the browse views at `/archives/a1` with a mocked API of `sample.siard`'s data
- **WHEN** the user selects `Schemas (1)`
- **THEN** the level-2 heading is `Schemas` and the grid has the columns Row, Schema name, Description, Types, Tables, Routines and Views and the row `1, SampleSchema, , 3, 2, 2, 2`
- **AND** `Schemas (1)` is still collapsed

#### Scenario: Filter
- **GIVEN** the mocked API of `sfdboe.siard`'s schemas `HR`, `OE` and `MDSYS`
- **WHEN** the user enters `oe` in the filter field of the schemas overview
- **THEN** only the row `OE` remains

#### Scenario: Schema request fails
- **GIVEN** the browse views are mounted at `/archives/a1/schemas`
- **WHEN** the request for schema 0 is answered 404
- **THEN** the views show the message that the archive is not or no longer open and the grid shows no row

#### Scenario: Session lost
- **GIVEN** the browse views are mounted at `/archives/a1/schemas` with a host callback for a lost session
- **WHEN** the request for schema 0 is answered 401
- **THEN** the callback is called once and no schema name is shown

### Requirement: Table page

A table's page SHALL show its name, number of records and description and a read-only grid of its columns (position, name, type) with the filter field of the other metadata grids, and no records. "Columns (n)" below the table SHALL open the same page; a missing description SHALL be shown empty.

#### Scenario: Table page
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user selects `TSIMPLE`
- **THEN** the page shows the name `TSIMPLE`, the number of records `4` and the description `Sample table with all predefined SQL data types`
- **AND** the columns grid has the columns Position, Column name and Column type and 25 rows, the first with position `1` and name `CCHAR`, and no records grid is shown
- **AND** when the user enters `cint` in the filter field, exactly the rows `CINTEGER`, `CINTERVALYEAR`, `CINTERVALDAY` and `CINTERVALSECOND` remain

#### Scenario: Columns node
- **GIVEN** the tree of `sample.siard` with `TSIMPLE` expanded
- **WHEN** the user selects `Columns (25)` below `TSIMPLE`
- **THEN** the page of `TSIMPLE` is shown
- **AND** when the user expands `Columns (25)`, it lists the 25 column names, `CINTEGER` linking to `/archives/a1/schemas/0/tables/0/columns/13`

#### Scenario: Table without a description
- **GIVEN** the mocked API answers `TSIMPLE` without a description
- **WHEN** the user opens `TSIMPLE`
- **THEN** the description field is empty and no text `null` appears on the page

#### Scenario: Table request fails
- **GIVEN** the browse views are mounted at the address of `TSIMPLE`
- **WHEN** the table request is answered 404
- **THEN** the views show the message that the archive is not or no longer open and no column is shown

#### Scenario: Session lost
- **GIVEN** the browse views are mounted at the address of `TSIMPLE` with a host callback for a lost session
- **WHEN** the table request is answered 401
- **THEN** the callback is called once and no column is shown

### Requirement: Records page

"Records (n)" below a table SHALL open the records page at `.../tables/{t}/records`: the table's name and number of records, the search and the records grid paged on the server, as the requirement "Shared browse views" describes. A table without records SHALL have no "Records" entry.

#### Scenario: Records page
- **GIVEN** the tree of `sample.siard` with `TSIMPLE` expanded
- **WHEN** the user selects `Records (4)`
- **THEN** the address is `/archives/a1/schemas/0/tables/0/records`, the level-2 heading is `Records`, the table name `TSIMPLE` and the number of records `4` are shown, and the grid shows 4 rows

#### Scenario: Records request fails
- **GIVEN** the browse views are mounted at `/archives/a1/schemas/0/tables/0/records`
- **WHEN** the rows request is answered 404
- **THEN** the views show the message that the archive is not or no longer open and no row remains visible

#### Scenario: Session lost
- **GIVEN** the browse views are mounted at `/archives/a1/schemas/0/tables/0/records` with a host callback for a lost session
- **WHEN** the rows request is answered 401
- **THEN** the callback is called once and no row data is shown

### Requirement: Column page

Each column below "Columns (n)" of a table or view SHALL open its page with the desktop column form's fields: name, position, LOB folder, MIME type, SQL type, UDT schema, UDT name, original type, allows null, default value, cardinality and description. The LOB folder SHALL be shown as text, as the archive stores it, and never opened. Missing values SHALL be shown empty. "Columns (n)" below a view SHALL open the view page.

#### Scenario: Column of a table
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user opens `CINTEGER` below `TSIMPLE`'s `Columns (25)`
- **THEN** the page shows position `14`, SQL type `INTEGER`, allows null `No`, and empty UDT schema, UDT name, LOB folder, MIME type and cardinality, with no text `null`

#### Scenario: Column with a LOB folder
- **GIVEN** the mocked API answers the column `CCLOB` with `lobFolder` `../lobs/`
- **WHEN** its page is shown
- **THEN** the LOB folder `../lobs/` is shown as text, not as a link, and no request contains `lobs`

#### Scenario: Column of a view
- **GIVEN** the tree of `sample.siard` with `VIEW1` expanded
- **WHEN** the user selects `Columns (3)`, expands it and opens `CONTENT`
- **THEN** first the page of `VIEW1` is shown, then the page of `CONTENT` with UDT schema `SampleSchema`, UDT name `TUDTS` and an empty SQL type

#### Scenario: Column request fails
- **GIVEN** the browse views are mounted at `/archives/a1/schemas/0/tables/0/columns/13`
- **WHEN** the table request is answered 404
- **THEN** the views show the message that the archive is not or no longer open and no column field is shown

#### Scenario: Session lost
- **GIVEN** the browse views are mounted at `/archives/a1/schemas/0/views/0/columns/2` with a host callback for a lost session
- **WHEN** the view request is answered 401
- **THEN** the callback is called once and no column field is shown

## REMOVED Requirements

### Requirement: Table description

**Reason**: The table page now shows the desktop table form's fields, of which the description is one; the records move to the records page.

**Migration**: See the requirements "Table page" (description, name, number of records, columns) and "Records page" (the records grid).
