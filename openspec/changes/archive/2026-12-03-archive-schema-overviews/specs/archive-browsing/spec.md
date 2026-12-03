## MODIFIED Requirements

### Requirement: Schema, table and view structure

The API SHALL expose by zero-based `index`: a schema with its tables (`name`, `rows`, `columnCount`), views (`name`, `columnCount`, `rows`), types and routines with their overview fields; a table with its description, row count and columns (`index`, `name`, `type`, `nullable`, `description`, `lob`); and a view with its description, `query`, `queryOriginal`, `rows` and columns (also `position`, `cardinality`). A row count or cardinality the archive does not set is `null`.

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

### Requirement: Types, attributes and their pages

"Types (n)" SHALL open the schema's name and description and a read-only grid of its types (name, category, instantiable, final, base, description, number of attributes). Each type SHALL open its page: its fields and a grid of its attributes (name, type, cardinality). Both grids SHALL have the users grid's quick filter. Below a type with attributes, "Attributes (n)" SHALL open the same page and list the attributes, each opening a page with all its fields. Missing values SHALL be shown empty.

#### Scenario: Types overview
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user selects `Types (3)` below `SampleSchema`
- **THEN** the page shows the schema name `SampleSchema` and an empty schema description (the archive has none)
- **AND** the grid has the columns Name, Category, Instantiable, Final, Base type, Description and Attributes and 3 rows: `TDISTINCT` with 0 attributes, `TUDTS` with 3 and `TUDTC` with 2
- **AND** when the user enters `tudt` in the filter field, exactly the rows `TUDTS` and `TUDTC` remain

#### Scenario: Type page and its attributes
- **GIVEN** the tree of `sample.siard` is shown with `Types (3)` expanded
- **WHEN** the user selects `TUDTS`
- **THEN** the page shows its name, category `udt` and a table of 3 attributes, `SOUND` with type `BLOB`
- **AND** when the user expands `TUDTS` and its `Attributes (3)`, the tree shows `Attributes (3)` linking to the same page, with the attributes `TABLEID`, `TRANSCRIPTION` and `SOUND` below it
- **AND** when the user enters `sound` in the attributes grid's filter field, only the row `SOUND` remains

#### Scenario: Type without attributes
- **GIVEN** the tree of `sample.siard` is shown with `Types (3)` expanded, whose type `TDISTINCT` has no attributes
- **WHEN** the user selects `TDISTINCT`
- **THEN** the page shows base type `INTEGER` and an attributes grid with no row
- **AND** the tree shows no `Attributes` entry and no toggle for `TDISTINCT`

#### Scenario: Attribute page
- **GIVEN** the type `TUDTC` of `sample.siard` and its `Attributes (2)` are expanded in the tree
- **WHEN** the user selects its attribute `NESTEDROW`
- **THEN** the page shows position `2`, UDT schema `SampleSchema` and UDT name `TUDTS`
- **AND** the SQL type, default value and cardinality are shown empty and no text `null` appears

#### Scenario: Type request fails
- **GIVEN** the browse views are mounted at the address of `TUDTS`
- **WHEN** the type request is answered 404
- **THEN** the views show the message that the archive is not or no longer open and no attribute is shown

#### Scenario: Session lost
- **GIVEN** the browse views are mounted at the address of `TUDTS` with a host callback for a lost session
- **WHEN** the type request is answered 401
- **THEN** the callback is called once and no attribute is shown

#### Scenario: Language
- **GIVEN** the interface language is German
- **WHEN** the tree and the types overview of `sample.siard` are shown
- **THEN** the tree shows `Typen (3)`, the base type column is labelled `Basistyp`, an instantiable type shows `Ja`, and no label shows a raw translation key

## ADDED Requirements

### Requirement: Schema page

Selecting a schema's name in the structure tree SHALL open the schema page without expanding any group: the schema's name and description, and one link per group the schema has, in tree order, labelled with the group's name and count and opening that group's overview.

#### Scenario: Schema page
- **GIVEN** an app mounts the browse views at `/archives/a1` with a mocked API of `sample.siard`'s data
- **WHEN** the user selects `SampleSchema` in the tree
- **THEN** the page shows the name `SampleSchema`, an empty description, and the links `Types (3)`, `Tables (2)`, `Routines (2)` and `Views (2)` in this order, pointing to `/archives/a1/schemas/0/types`, `.../tables`, `.../routines` and `.../views`
- **AND** all groups in the tree are still collapsed
- **AND** when the user selects the link `Views (2)`, the views overview is shown

#### Scenario: Schema with only tables
- **GIVEN** the mocked schema `HR` of `sfdboe.siard` has 6 tables but no types, routines or views
- **WHEN** the user selects `HR` in the tree
- **THEN** the page shows exactly one group link, `Tables (6)`

#### Scenario: Schema request fails
- **GIVEN** the browse views are mounted at `/archives/a1/schemas/0`
- **WHEN** the request for schema 0 is answered 404
- **THEN** the views show the message that the archive is not or no longer open and no group link is shown

#### Scenario: Session lost
- **GIVEN** the browse views are mounted at `/archives/a1/schemas/0` with a host callback for a lost session
- **WHEN** the request for schema 0 is answered 401
- **THEN** the callback is called once and neither the schema name nor a group link is shown

### Requirement: Tables and views overviews

"Tables (n)" and "Views (n)" SHALL open the schema's name and description and a read-only grid with the quick filter of the other metadata grids. The tables grid SHALL have the columns row, table name, number of columns and number of rows; the views grid row, view name, number of columns and number of rows. Selecting a group SHALL not expand it. A row count the archive does not set SHALL be shown empty.

#### Scenario: Tables overview
- **GIVEN** an app mounts the browse views at `/archives/a1` with a mocked API of `sample.siard`'s data
- **WHEN** the user selects `Tables (2)` below `SampleSchema`
- **THEN** the page shows the schema name `SampleSchema` and a grid with the columns Row, Table name, Columns and Records and the rows `1, TSIMPLE, 25, 4` and `2, TCOMPLEX, 5, 2`
- **AND** `Tables (2)` is still collapsed
- **AND** when the user enters `complex` in the filter field, only the row `TCOMPLEX` remains

#### Scenario: Views overview
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user selects `Views (2)` below `SampleSchema`
- **THEN** the grid has the columns Row, View name, Columns and Records and the rows `1, VIEW1, 3, 0` and `2, VIEW2, 2, 0`

#### Scenario: View without a row count
- **GIVEN** the mocked API of `sample.siard`'s data answers `VIEW2` with `rows` `null`
- **WHEN** the user selects `Views (2)`
- **THEN** the row `VIEW2` shows an empty number of records and no text `null` or `-1` appears in the grid

#### Scenario: Schema request fails
- **GIVEN** the browse views are mounted at `/archives/a1/schemas/0/tables`
- **WHEN** the request for schema 0 is answered 404
- **THEN** the views show the message that the archive is not or no longer open and the grid shows no row

#### Scenario: Session lost
- **GIVEN** the browse views are mounted at `/archives/a1/schemas/0/views` with a host callback for a lost session
- **WHEN** the request for schema 0 is answered 401
- **THEN** the callback is called once and the grid shows no row

### Requirement: View page

A view's page SHALL show its fields name, original query, standard query, number of records and description, and a read-only grid of its columns (position, name, type, cardinality) with the quick filter of the other metadata grids. Both queries SHALL be shown in full as multi-line blocks, like a routine's source. Missing values SHALL be shown empty.

#### Scenario: View page
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data and `Views (2)` expanded
- **WHEN** the user selects `VIEW2`
- **THEN** the page shows the original query `SELECT COL1, COL2 FROM SOMETABLE`, an empty standard query, number of records `0` and description `Projection of SOMETABLE`
- **AND** the columns grid has the rows `1, ID, INTEGER` and `2, NAME, VARCHAR(256)`, each with an empty cardinality
- **AND** when the user enters `name` in the columns grid's filter field, only the row `NAME` remains

#### Scenario: Column without an SQL type
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user opens `VIEW1`, whose column `CONTENT` has the user-defined type `TUDTS` and no SQL type
- **THEN** the row `CONTENT` shows an empty type and no text `null` appears on the page

#### Scenario: View request fails
- **GIVEN** the browse views are mounted at the address of `VIEW2`
- **WHEN** the view request is answered 404
- **THEN** the views show the message that the archive is not or no longer open and no column is shown

#### Scenario: Session lost
- **GIVEN** the browse views are mounted at the address of `VIEW2` with a host callback for a lost session
- **WHEN** the view request is answered 401
- **THEN** the callback is called once and neither the query nor a column is shown

### Requirement: Table description

A table's page SHALL show the table's description in a field above its row count and data grid; a table without a description SHALL show the field empty.

#### Scenario: Table with a description
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user opens `TSIMPLE`
- **THEN** the description `Sample table with all predefined SQL data types` is shown above the row count `4` and the grid

#### Scenario: Table without a description
- **GIVEN** the mocked API answers `TSIMPLE` without a description
- **WHEN** the user opens `TSIMPLE`
- **THEN** the description field is empty and no text `null` appears on the page

#### Scenario: Table request fails
- **GIVEN** the browse views are mounted at the address of `TSIMPLE`
- **WHEN** the table request is answered 404
- **THEN** the views show the message that the archive is not or no longer open and no description is shown

#### Scenario: Session lost
- **GIVEN** the browse views are mounted at the address of `TSIMPLE` with a host callback for a lost session
- **WHEN** the table request is answered 401
- **THEN** the callback is called once and no description is shown

### Requirement: Kind of a detail page

The page of a schema, table, view, type, attribute, routine or parameter SHALL name its kind in its heading: a caption with the kind above the name, read together as one heading (for example `Table TSIMPLE`), in the interface language. Overview pages SHALL keep their title without a caption.

#### Scenario: Kind in the heading
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user opens, one after the other, `SampleSchema`, `TSIMPLE`, `VIEW2`, `TUDTS`, its attribute `SOUND`, `compare` and its parameter `s1`
- **THEN** the level-2 heading is, in turn, `Schema SampleSchema`, `Table TSIMPLE`, `View VIEW2`, `Type TUDTS`, `Attribute SOUND`, `Routine compare` and `Parameter s1`

#### Scenario: Overview without a kind
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user selects `Tables (2)`
- **THEN** the level-2 heading is `Tables`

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
