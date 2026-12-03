## MODIFIED Requirements

### Requirement: Schema, table and view structure

The API SHALL expose, addressed by zero-based indexes: a schema with its tables (`index`, `name`, `rows`), views (`index`, `name`), user-defined types (`index`, `name`, `category`, `instantiable`, `final`, `base`, `description`, `attributeCount`) and routines (`index`, `name`, `specificName`, `characteristics`, `returnType`, `parameterCount`); a table with its description, row count and columns (`index`, `name`, `type`, `nullable`, `description`, `lob`); and a view with its description, defining query and columns.

#### Scenario: Tables of a schema
- **GIVEN** `sample.siard` is open
- **WHEN** `GET /api/archives/{archiveId}/schemas/0` is requested
- **THEN** `tables` lists `TSIMPLE` with `rows` 4 and `TCOMPLEX` with `rows` 2
- **AND** `views` lists `VIEW1` and `VIEW2`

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

#### Scenario: Index out of range
- **GIVEN** `sample.siard` is open
- **WHEN** `GET /api/archives/{archiveId}/schemas/7` or `.../schemas/0/tables/99` or `.../schemas/-1` is requested
- **THEN** each response status is 404 with content type `application/problem+json`

#### Scenario: Request without a session
- **GIVEN** `sample.siard` is open in a scope
- **WHEN** `GET /api/archives/{archiveId}/schemas/0` is requested without a valid session
- **THEN** the response status is 401 and the body contains none of the names `SampleSchema`, `TSIMPLE` and `TUDTS`

#### Scenario: Names are data, never paths
- **GIVEN** a schema or table whose name contains `../` or a path separator
- **WHEN** its structure is requested by index
- **THEN** the name is returned verbatim as JSON text
- **AND** no filesystem access outside the archive occurs

## ADDED Requirements

### Requirement: Type and routine details

`GET .../schemas/{s}/types/{t}` SHALL return 200 with the type's overview fields and its attributes (`name`, `position`, `type`, `typeSchema`, `typeName`, `typeOriginal`, `nullable`, `defaultValue`, `cardinality`, `description`). `GET .../schemas/{s}/routines/{r}` SHALL return the routine's overview fields, `source`, `body`, `description` and its parameters: the attribute fields without `nullable` and `defaultValue`, plus `mode`. Missing values SHALL be `null`; positions start at 1.

#### Scenario: Attributes of a type
- **GIVEN** `sfdboe.siard` is open
- **WHEN** `GET /api/archives/{archiveId}/schemas/1/types/0` is requested (schema `OE`, type `CUST_ADDRESS_TYP`)
- **THEN** the response status is 200 with content type `application/json` and `name` is `CUST_ADDRESS_TYP`
- **AND** `attributes` are `STREET_ADDRESS`, `POSTAL_CODE`, `CITY`, `STATE_PROVINCE`, `COUNTRY_ID` with positions 1 to 5
- **AND** `CITY` has type `VARCHAR(30)`, `nullable` true and `cardinality` `null`

#### Scenario: Attribute of a user-defined type
- **GIVEN** `sample.siard` is open
- **WHEN** `GET /api/archives/{archiveId}/schemas/0/types/2` is requested (type `TUDTC`)
- **THEN** its attribute `NESTEDROW` has `type` `null`, `typeSchema` `SampleSchema` and `typeName` `TUDTS`

#### Scenario: Routine with source and parameters
- **GIVEN** `sample-datalink-2-2.siard` is open, whose routine `compare` stores its source with escaped line breaks (`\u000D\u000A`), as SIARD Suite writes them
- **WHEN** `GET /api/archives/{archiveId}/schemas/0/routines/1` is requested (routine `compare`)
- **THEN** the response status is 200, `returnType` is `INTEGER`, `body` is `null` and `source` is the 6-line text starting `int iCompare = 0;`, with its line breaks
- **AND** for `sample.siard`, whose `compare` has unescaped line breaks in the XML, `source` is the same text on one line, as the desktop reads it
- **AND** `parameters` are `s1` (position 1) and `s2` (position 2), each with mode `IN` and type `VARCHAR(256)`

#### Scenario: Index out of range
- **GIVEN** `sample.siard` is open
- **WHEN** `.../schemas/0/types/3`, `.../schemas/0/routines/2`, `.../schemas/0/types/-1` or `.../schemas/7/routines/0` is requested
- **THEN** each response status is 404 with content type `application/problem+json`

#### Scenario: Archive of another scope
- **GIVEN** `sample.siard` is open in scope A
- **WHEN** a caller of scope B requests `.../schemas/0/routines/1` with A's archive id
- **THEN** the response status is 404 and the body equals the body for an id that was never issued

#### Scenario: Request without a session
- **GIVEN** `sample.siard` is open in a scope
- **WHEN** `GET /api/archives/{archiveId}/schemas/0/routines/1` is requested without a valid session
- **THEN** the response status is 401 and the body contains neither the source text `iCompare` nor the parameter type `VARCHAR(256)`

### Requirement: Schema groups in the structure tree

The structure tree of the shared browse views SHALL show each schema's entries in groups, in this order: "Types (n)", "Tables (n)", "Routines (n)", "Views (n)", labelled with their count and each shown only when the schema has at least one. Each group SHALL start collapsed and expand or collapse only through its toggle, never by selecting an entry; when the tree first loads on an address, the nodes above that page start expanded. The links of tables and views SHALL stay unchanged.

#### Scenario: Groups of a schema
- **GIVEN** an app mounts the browse views at `/archives/a1` with a mocked API of `sample.siard`'s data
- **WHEN** the tree is shown
- **THEN** below `SampleSchema` it shows `Types (3)`, `Tables (2)`, `Routines (2)` and `Views (2)` in this order, each collapsed, and no table link is shown
- **AND** when the user expands `Tables (2)`, the link `TSIMPLE` points to `/archives/a1/schemas/0/tables/0`

#### Scenario: Group of the shown page starts expanded
- **GIVEN** an app mounts the browse views at `/archives/a1/schemas/0/tables/0` with a mocked API of `sample.siard`'s data
- **WHEN** the tree is shown
- **THEN** `Tables (2)` is expanded and `TSIMPLE` is marked as the current page
- **AND** `Types (3)`, `Routines (2)` and `Views (2)` are collapsed

#### Scenario: Selecting does not expand
- **GIVEN** the tree of `sample.siard` is shown with all groups collapsed
- **WHEN** the user selects `Types (3)`, then expands `Types (3)` with its toggle and selects `TUDTS`
- **THEN** the types overview and then the page of `TUDTS` are shown
- **AND** after the first selection `Types (3)` is still collapsed, and after the second `TUDTS` is still collapsed

#### Scenario: Collapse and expand
- **GIVEN** the tree of `sample.siard` is shown with `Tables (2)` expanded
- **WHEN** the user collapses `Tables (2)`
- **THEN** the links `TSIMPLE` and `TCOMPLEX` are no longer shown and the group's toggle reports collapsed
- **AND** when the user expands it again, both links are shown

#### Scenario: Empty groups are not shown
- **GIVEN** the mocked schema `HR` of `sfdboe.siard` has 6 tables but no types, routines or views
- **WHEN** the tree is shown
- **THEN** below `HR` it shows only the group `Tables (6)`

#### Scenario: Schema request fails
- **GIVEN** the browse views are mounted at `/archives/a1`
- **WHEN** the request for schema 0 is answered 404
- **THEN** the views show the message that the archive is not or no longer open and no group of that schema is shown

#### Scenario: Session lost
- **GIVEN** the browse views are mounted with a host callback for a lost session
- **WHEN** the request for schema 0 is answered 401
- **THEN** the callback is called once and no group of that schema is shown

### Requirement: Types, attributes and their pages

"Types (n)" SHALL open the schema's name and description and a read-only grid of its types (name, category, instantiable, final, base, description). Each type SHALL open its page: its fields and a grid of its attributes (name, type, cardinality). Both grids SHALL have the users grid's quick filter. Below a type with attributes, "Attributes (n)" SHALL open the same page and list the attributes, each opening a page with all its fields. Missing values SHALL be shown empty.

#### Scenario: Types overview
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user selects `Types (3)` below `SampleSchema`
- **THEN** the page shows the schema name `SampleSchema` and an empty schema description (the archive has none)
- **AND** the grid has the columns Name, Category, Instantiable, Final, Base type and Description and 3 rows, the first `TDISTINCT`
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

### Requirement: Routines, parameters and their pages

"Routines (n)" SHALL open the schema's name and description and a read-only grid of its routines (row, name, specific name, characteristics, return type, number of parameters). Each routine SHALL open its page: its fields, source and body in full with line breaks, a grid of its parameters (position, name, mode, type, cardinality). Both grids SHALL have the users grid's quick filter. A routine's "Parameters (n)" SHALL open the same page and list them, each opening a page with all its fields.

#### Scenario: Routines overview
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user selects `Routines (2)` below `SampleSchema`
- **THEN** the page shows the schema name `SampleSchema` and an empty schema description (the archive has none)
- **AND** the grid has the columns Row, Name, Specific name, Characteristics, Return type and Parameters and 2 rows
- **AND** the row of `compare` shows row `2`, return type `INTEGER` and `2` parameters

#### Scenario: Routine page with source
- **GIVEN** the tree of `sample.siard` is shown with `Routines (2)` expanded, and the mocked source of `compare` is the 6-line text of `sample-datalink-2-2.siard`
- **WHEN** the user selects `compare`
- **THEN** the page shows the return type `INTEGER`, the source in 6 lines in a read-only field, and a grid of the parameters `s1` and `s2`
- **AND** when the user enters `s2` in the parameters grid's filter field, only the row `s2` remains
- **AND** when the user expands `compare` and its `Parameters (2)`, the tree shows `Parameters (2)` linking to the same page, with `s1` and `s2` below it

#### Scenario: Parameter page
- **GIVEN** the routine `compare` of `sample.siard` and its `Parameters (2)` are expanded in the tree
- **WHEN** the user selects its parameter `s2`
- **THEN** the page shows position `2`, mode `IN` and type `VARCHAR(256)`
- **AND** type schema, type name, original type, cardinality and description are shown empty and no text `null` appears

#### Scenario: Routine without parameters
- **GIVEN** the mocked routine `INSERT_ORD_LINE` of `sfdboe.siard` has no parameters
- **WHEN** the user selects it
- **THEN** the page shows its parameters grid with no row
- **AND** the tree shows no `Parameters` entry and no toggle for `INSERT_ORD_LINE`

#### Scenario: Routine request fails
- **GIVEN** the browse views are mounted at the address of `compare`
- **WHEN** the routine request is answered 404
- **THEN** the views show the message that the archive is not or no longer open and neither source nor parameters are shown

#### Scenario: Session lost
- **GIVEN** the browse views are mounted at the address of `compare` with a host callback for a lost session
- **WHEN** the routine request is answered 401
- **THEN** the callback is called once and neither source nor parameters are shown

#### Scenario: Language
- **GIVEN** the interface language is German
- **WHEN** the page of `compare` is shown and the user expands `compare` in the tree
- **THEN** the tree shows `Routinen (2)` and `Parameter (2)`, the source is labelled `Quellcode der Routine`, and no label shows a raw translation key
