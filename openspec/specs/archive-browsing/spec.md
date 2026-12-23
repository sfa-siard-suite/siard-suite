# archive-browsing Specification

## Purpose

Lets a user of either web app browse an already opened SIARD archive read-only: its metadata, schemas, tables and views, the rows of a table in pages, a bounded text search within a table, and the content of large objects, through one shared API and one shared set of views.

## Requirements

### Requirement: Archive metadata

`GET /api/archives/{archiveId}` SHALL return 200 with the archive's `dbName`, `description`, `dataOwner`, `dataOriginTimespan`, `archiver`, `archiverContact`, `archivalDate`, `version`, `databaseProduct`, `connection`, `databaseUser`, `lobFolder`, the number of its users, roles and privileges (`userCount`, `roleCount`, `privilegeCount`) and the list of its schemas (`index`, `name`). A field the archive does not contain SHALL be `null`.

#### Scenario: Metadata of the sample archive
- **GIVEN** the fixture `sample.siard` is open in the caller's scope
- **WHEN** `GET /api/archives/{archiveId}` is requested
- **THEN** the response status is 200 with content type `application/json`
- **AND** `dbName` is `Sample Database`, `archiver` is `Hartwig Thomas` and `archivalDate` is `2018-02-01`
- **AND** `databaseProduct` is `Fictitious SIARD database`, `connection` is `jdbc:siard:sample` and `databaseUser` is `SampleUser`
- **AND** `userCount` is 2, `roleCount` is 0 and `privilegeCount` is 1
- **AND** `schemas` contains exactly one entry with `index` 0 and `name` `SampleSchema`

#### Scenario: Field missing in the archive
- **GIVEN** the fixture `sample.siard`, whose metadata has no `lobFolder`, is open in the caller's scope
- **WHEN** `GET /api/archives/{archiveId}` is requested
- **THEN** the response status is 200 and `lobFolder` is `null`

#### Scenario: Unknown archive id
- **GIVEN** an id that was never issued
- **WHEN** `GET /api/archives/{archiveId}` is requested
- **THEN** the response status is 404 with content type `application/problem+json`

#### Scenario: Archive of another scope
- **GIVEN** `sample.siard` is open in scope A
- **WHEN** a caller of scope B requests `GET /api/archives/{archiveId}` with A's archive id
- **THEN** the response status is 404 with content type `application/problem+json` and the body contains none of the archive's metadata values

#### Scenario: Write methods are rejected
- **GIVEN** an open archive
- **WHEN** `PUT /api/archives/{archiveId}` or `POST /api/archives/{archiveId}` is requested
- **THEN** the response status is 405 with content type `application/problem+json`
- **AND** the archive file is unchanged (same size and modification time)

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

### Requirement: Paged table rows

`GET /api/archives/{archiveId}/schemas/{s}/tables/{t}/rows?offset=&limit=` SHALL return the `total` row count, the `offset` and at most `limit` rows, each with its zero-based `row` number and one cell per column. `offset` defaults to 0, `limit` to 100 and is at most 1000.

#### Scenario: Page of rows
- **GIVEN** the table `payment` (16049 rows) of `sfdbsakila.siard` is open
- **WHEN** `rows?offset=200&limit=50` is requested
- **THEN** `total` is 16049, `offset` is 200 and exactly 50 rows are returned
- **AND** their `row` numbers are 200 to 249 in order

#### Scenario: Last partial page and offset beyond the end
- **GIVEN** the table `payment` is open
- **WHEN** `rows?offset=16040&limit=100` and `rows?offset=20000&limit=100` are requested
- **THEN** the first returns exactly 9 rows
- **AND** the second returns 200 with an empty `rows` list and `total` 16049

#### Scenario: Invalid paging parameters
- **GIVEN** an open table
- **WHEN** rows are requested with `offset=-1`, with `limit=0`, with `limit=1001` and with `offset=abc`
- **THEN** each response status is 400 with content type `application/problem+json`
- **AND** none of the bodies contains row data

#### Scenario: Forward paging does not rescan
- **GIVEN** the table `payment` is open and the first page (offset 0, limit 100) was returned
- **WHEN** the next pages (offsets 100, 200, ... 1900) are requested in order
- **THEN** for each page the number of records read from the archive file is at most 100
- **AND** requesting offset 0 again afterwards also reads at most 100 records

### Requirement: Cell values

Each cell SHALL be an object `{"type":"null"}` for an SQL NULL, `{"type":"text","value":…,"truncated":…}` for textual and numeric content, or `{"type":"lob","length":…}` for binary and large-object content. Text longer than 4096 characters SHALL be cut at 4096 with `truncated` true. Structured values (arrays, user-defined types) SHALL be delivered as text.

#### Scenario: Text, null and numeric cells
- **GIVEN** the table `TSIMPLE` of `sample.siard` is open
- **WHEN** its rows are requested
- **THEN** a NULL cell is `{"type":"null"}`
- **AND** every other non-binary cell has `type` `text` and a string `value` equal to what the desktop app shows for the same cell, cut at 4096 characters
- **AND** `truncated` is true exactly for the cells whose text is longer than 4096 characters (the fixture's CLOBs)

#### Scenario: Large text is truncated
- **GIVEN** a crafted archive (built in the test) with a text cell of 100000 characters
- **WHEN** its row is requested
- **THEN** the cell's `value` has length 4096 and `truncated` is true
- **AND** the full text is available through the content endpoint

#### Scenario: Large object cells carry no content
- **GIVEN** the tables `TSIMPLE` (binary columns, LOB files up to 1 MB) and `TCOMPLEX` (LOBs nested in structured values) of `sample.siard`
- **WHEN** their rows are requested
- **THEN** each binary cell has `type` `lob` and a `length` greater than 0
- **AND** the `TSIMPLE` response body is smaller than its binary LOB files together (more than 1 MB)
- **AND** the `TCOMPLEX` response body is smaller than 20000 bytes although its LOB files total more than 100000 bytes

### Requirement: Large object content

`GET /api/archives/{archiveId}/schemas/{s}/tables/{t}/rows/{row}/columns/{c}/content` SHALL stream the cell's full bytes with content type `application/octet-stream`, `Content-Disposition: attachment` with a file name derived only from the table, row and column indexes, and `X-Content-Type-Options: nosniff`. The archive SHALL be available for further requests as soon as a download completes, fails or is aborted by the client.

#### Scenario: Download of a binary LOB
- **GIVEN** `sample.siard` is open and a LOB cell of known length
- **WHEN** its content endpoint is requested
- **THEN** the response status is 200 and the body's length equals the cell's `length`
- **AND** the body's bytes equal the entry's bytes in the archive

#### Scenario: Cell without content
- **GIVEN** a NULL cell, a numeric cell, and a row number beyond the table
- **WHEN** the content endpoint is requested for each
- **THEN** the NULL cell and the row beyond the table answer 404 with `application/problem+json`
- **AND** the numeric cell answers its text as bytes with status 200

#### Scenario: Active content is never rendered by the browser
- **GIVEN** a LOB whose bytes are `<script>alert(1)</script>` and whose name suggests `.html`
- **WHEN** its content is requested
- **THEN** the content type is `application/octet-stream`, `Content-Disposition` starts with `attachment` and `X-Content-Type-Options` is `nosniff`
- **AND** the file name contains no character outside `[A-Za-z0-9._-]`

#### Scenario: Aborted download releases the archive
- **GIVEN** a crafted archive with a LOB larger than the server's output buffers, and a lock timeout of 1 second
- **WHEN** a client starts downloading its content, reads part of the body and closes the connection
- **THEN** a following `GET /api/archives/{archiveId}` on the same archive returns 200, not 503

#### Scenario: A download that is never written releases the archive
- **GIVEN** `sample.siard` is open and a lock timeout of 1 second
- **WHEN** its content endpoint is requested with `HEAD`, and, while another request holds the archive, a client requests the content with `GET` and closes the connection before the body is written
- **THEN** after each, a following `GET /api/archives/{archiveId}` on the same archive returns 200, not 503

### Requirement: Bounded search in a table

`GET .../tables/{t}/search?q=&matchCase=&afterRow=&untilRow=` SHALL find the next row after `afterRow` (default -1) and before `untilRow` (default: the table's number of rows) with a text cell containing `q`, scanning at most 20000 rows or 5 seconds per request, and return `found`, `row`, `columns` (every matching column of that row, ascending; always present, empty when nothing was found) and `complete`. When the scan stops without a match before the end, `found` is false, `complete` is false and `nextRow` tells where to continue. Reaching `untilRow` or the table's end answers `complete` true. Search SHALL compare the displayed text of each cell: the first 4096 characters of every textual and numeric cell, including CLOB, NCLOB and XML cells; text beyond 4096 characters and binary cells are not searched.

#### Scenario: Match found
- **GIVEN** the table `customer` (599 rows) of `sfdbsakila.siard` is open, where `WILSON` occurs only in row 7 (`last_name`, column 3, and `email`, column 4)
- **WHEN** `q=WILSON` is searched with `afterRow=-1`
- **THEN** `found` is true, `row` is 7 and `columns` is `[3, 4]`

#### Scenario: Continue after a match and reach the end
- **GIVEN** the previous search for `WILSON` in `customer` found row 7
- **WHEN** the search is repeated with `afterRow=7`
- **THEN** `found` is false, `complete` is true and `columns` is `[]`

#### Scenario: Search ends before the end row
- **GIVEN** the table `customer` of `sfdbsakila.siard` is open, where `WILSON` occurs only in row 7
- **WHEN** `q=WILSON` is searched with `afterRow=-1`, once with `untilRow=7` and once with `untilRow=8`
- **THEN** the first returns `found` false and `complete` true
- **AND** the second returns `found` true and `row` 7

#### Scenario: Scan budget is exhausted
- **GIVEN** the table `payment` (16049 rows) and the search value `zzz`, which occurs nowhere, with the row budget configured to 5000 rows and the time budget high enough not to trigger
- **WHEN** the search is requested with `afterRow=-1`
- **THEN** `found` is false, `complete` is false and `nextRow` is 5000
- **AND** repeating with `afterRow=4999` continues at row 5000

#### Scenario: Invalid search input
- **GIVEN** an open table
- **WHEN** search is requested with an empty `q`, with a `q` of 201 characters, with `afterRow=-2` and with `untilRow=-1`
- **THEN** each response status is 400 with content type `application/problem+json`

#### Scenario: Empty range
- **GIVEN** the table `customer` of `sfdbsakila.siard` is open
- **WHEN** `q=WILSON` is searched with `afterRow=7` and `untilRow=8`
- **THEN** the response status is 200, `found` is false and `complete` is true

#### Scenario: Search covers only the displayed text
- **GIVEN** the crafted archive with a text cell of 100000 characters (see "Large text is truncated"), containing the value `alpha42` within its first 4096 characters and `omega42` only at position 50000
- **WHEN** `q=alpha42` and `q=omega42` are searched with `afterRow=-1`
- **THEN** the first returns `found` true with the row of that cell and `columns` holding only its column
- **AND** the second returns `found` false and `complete` true

#### Scenario: Search honours case option
- **GIVEN** the table `customer` of `sfdbsakila.siard`, where `smith` occurs only in upper case (`SMITH` in row 0)
- **WHEN** `q=smith` is searched with `afterRow=-1` once with `matchCase=true` and once with `matchCase=false`
- **THEN** the first returns `found` false and the second returns `found` true

#### Scenario: Search does not disturb paging
- **GIVEN** the table `payment` is open, its pages were requested in order up to offset 1900 (limit 100), and the row budget is configured to 5000 rows
- **WHEN** `q=zzz` is searched with `afterRow=-1`, the search is continued with `afterRow=4999`, and then the page at offset 2000 is requested
- **THEN** the two search requests together read at most 10000 records from the archive file
- **AND** the page request reads at most 100 records

#### Scenario: Search needs a session
- **GIVEN** `sfdbsakila.siard` registered in a scope and a request without a valid session (no scope)
- **WHEN** `q=WILSON` is searched in `customer`
- **THEN** the response status is 401 with problem details
- **AND** the body contains no `found`, `row` or `columns`

### Requirement: The archive API is described and stays consistent across apps

The archive endpoints SHALL be described by a committed OpenAPI description of the shared backend. Each app's own generated description SHALL contain the shared paths and schemas unchanged.

#### Scenario: Core description is current
- **GIVEN** the repository
- **WHEN** the shared backend's description check runs
- **THEN** it passes only if the generated description equals the committed one

#### Scenario: App description carries the shared API
- **GIVEN** the local app's generated description
- **WHEN** its `/api/archives/**` paths and their schemas are compared with the shared description
- **THEN** they are equal

#### Scenario: API drift fails the build
- **GIVEN** a changed row DTO field in the shared backend without regenerating the description
- **WHEN** `./gradlew :siard-web:backend-core:check` runs
- **THEN** the build fails and names the command that regenerates the description

### Requirement: Shared browse views

The shared frontend package SHALL provide archive browse views that, given an `archiveId`, show the archive's structure as a tree of schemas, tables and views, a table's records in a grid paged on the server (100 rows per page), a search with Next and Previous that shows each match (see "Table search shows the match"), and a download action for large-object cells. All texts SHALL exist in German, French, Italian and English.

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
- **GIVEN** a table's records are shown and the API reports a match in row 750, column 1
- **WHEN** the user searches and chooses "Next"
- **THEN** the page containing row 750 is shown, row 750 is highlighted and its cell in column 1 is marked
- **AND** when the API answers `found: false, complete: false` the view continues the search from `nextRow` until it finds a match or the search ends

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

### Requirement: Data link cells and content outside the archive

A DATALINK cell SHALL be shown as the desktop app shows it: as text holding the content of its file, or empty (`{"type":"text","value":"","truncated":false}`) when that content cannot be read as text, decided per cell. A cell of any type that points outside the archive by URL (`dlurlpathonly`) SHALL be shown empty and its content SHALL NOT be read: its download is empty, search finds nothing in it, and the URL is never opened.

#### Scenario: Data link cells show their text
- **GIVEN** the table `TSIMPLE` of `sample-datalink-2-2.siard` is open, whose column `COLUMN_DATALINK` holds files of 79 bytes of ASCII text
- **WHEN** its rows are requested, a `COLUMN_DATALINK` cell's content is downloaded and the table is searched for that text
- **THEN** the response status is 200 and each `COLUMN_DATALINK` cell is a text cell holding its file's text, as the desktop app shows it
- **AND** the download answers that text and the search finds it in that column

#### Scenario: A data link that cannot be read is shown empty
- **GIVEN** a crafted variant of `sample-datalink-2-2.siard` whose first `COLUMN_DATALINK` file holds bytes that are not UTF-8 (like the JPEG in `test.siard`)
- **WHEN** the rows of `TSIMPLE` are requested
- **THEN** the response status is 200 and that cell is `{"type":"text","value":"","truncated":false}`, as the desktop app shows it
- **AND** the other `COLUMN_DATALINK` cells keep their text, and the empty cell's download is empty

#### Scenario: Content outside the archive is not followed
- **GIVEN** a crafted variant of `sample-datalink-2-2.siard` whose table schema allows `dlurlpathonly` and whose first `CBLOB` cell holds the URL of a local file, once instead of its stored file and once next to it
- **WHEN** the rows of `TSIMPLE` are requested, the cell's content is downloaded and the table is searched for the file's name
- **THEN** the cell is `{"type":"text","value":"","truncated":false}`, the download is empty and the search finds nothing
- **AND** the linked file is never opened

#### Scenario: Data link cells need a session
- **GIVEN** `sample-datalink-2-2.siard` registered in a scope and a request without a valid session (no scope)
- **WHEN** the rows of `TSIMPLE` or the content of a `COLUMN_DATALINK` cell are requested
- **THEN** the response status is 401 with problem details
- **AND** the body contains no cells and no cell content

### Requirement: Database metadata view

The structure tree of the shared browse views SHALL start with the archive's database name, linking to the views' mount point (e.g. `/archives/{archiveId}`). At that address the views SHALL show the metadata fields of the archive metadata response, except `schemas`, `formatEditable`, `fileWritable`, `revision` and `fileName`, labelled in the interface language and read-only unless the host app enables editing (see `archive-metadata-editing`).

#### Scenario: Metadata is the start page
- **GIVEN** an app mounts the browse views for `sample.siard` at `/archives/a1` with a mocked API of its fixture data, without enabling editing
- **WHEN** `/archives/a1` is shown
- **THEN** the first entry of the structure tree is `Sample Database`, marked as the current page, and it links to `/archives/a1`
- **AND** the view shows `Fictitious SIARD database`, `jdbc:siard:sample`, `SampleUser`, `Public`, `August 2016`, `Hartwig Thomas` and `info@enterag.ch`, each next to its label
- **AND** the view contains no input field and no save button

#### Scenario: Back to the metadata from a table
- **GIVEN** the browse views show the table `TSIMPLE` at `/archives/a1/schemas/0/tables/0`
- **WHEN** the user selects `Sample Database` in the structure tree
- **THEN** the address is `/archives/a1` and the metadata view replaces the table

#### Scenario: Missing values
- **GIVEN** the API returns `lobFolder: null` and `description: null`
- **WHEN** the metadata view is shown
- **THEN** the LOB folder and description labels are shown with an empty value and no text `null` appears

#### Scenario: Archive no longer open
- **GIVEN** the metadata view is shown without unsaved changes (with changes, see "A lost archive keeps the unsaved changes readable" in `archive-metadata-editing`)
- **WHEN** the metadata request is answered 404
- **THEN** the views show the message that the archive is not or no longer open
- **AND** no metadata value remains visible

#### Scenario: Session lost
- **GIVEN** the browse views are mounted with a host callback for a lost session
- **WHEN** the metadata request is answered 401
- **THEN** the callback is called once and no metadata value is shown

#### Scenario: Language
- **GIVEN** the interface language is German
- **WHEN** the metadata view is shown
- **THEN** the label of the database product is `Datenbankprodukt`, the archival date `2018-02-01` is shown as `01.02.2018`, and no label shows a raw translation key

#### Scenario: Editing fields are not shown as metadata
- **GIVEN** the API returns `formatEditable` true, `fileWritable` true and a `revision`
- **WHEN** the metadata view is shown
- **THEN** no label or value shows `formatEditable`, `fileWritable` or the revision

### Requirement: Users, roles and privileges

`GET /api/archives/{archiveId}/users`, `/roles` and `/privileges` SHALL return 200 with the complete list of the archive's users (`name`, `description`), roles (`name`, `admin`, `description`) or privileges (`type`, `object`, `grantor`, `grantee`, `option`, `description`), in the order of the archive's metadata. A field the archive does not contain SHALL be `null`.

#### Scenario: Users of the sample archive
- **GIVEN** the fixture `sample.siard` is open in the caller's scope
- **WHEN** `GET /api/archives/{archiveId}/users` is requested
- **THEN** the response status is 200 with content type `application/json`
- **AND** the body is a list of 2 entries: `User1` with description `First database user`, then `User2` with description `null`

#### Scenario: Roles and privileges of an Oracle archive
- **GIVEN** the fixture `sfdboe.siard` is open in the caller's scope
- **WHEN** `GET /api/archives/{archiveId}/roles` and `GET /api/archives/{archiveId}/privileges` are requested
- **THEN** both respond 200; the roles are `PM` and `BI`, each with admin `OE`
- **AND** the privileges are 25 entries, the first with type `REFERENCES`, object `HR.COUNTRIES`, grantor `HR`, grantee `OE` and option `null`

#### Scenario: Empty list and empty value
- **GIVEN** the fixtures `sample.siard` (no roles) and `sql1999.siard` (role `public` with an empty admin) are open in the caller's scope
- **WHEN** `GET /api/archives/{archiveId}/roles` is requested for each
- **THEN** both respond 200: `sample.siard` with an empty list, `sql1999.siard` with one entry named `public` whose admin is `""`

#### Scenario: Unknown archive id
- **GIVEN** an id that was never issued
- **WHEN** `GET /api/archives/{archiveId}/users`, `/roles` or `/privileges` is requested
- **THEN** each response status is 404 with content type `application/problem+json`

#### Scenario: Archive of another scope
- **GIVEN** `sfdboe.siard` is open in scope A
- **WHEN** a caller of scope B requests `GET /api/archives/{archiveId}/privileges` with A's archive id
- **THEN** the response status is 404 and the body equals the body for an id that was never issued

### Requirement: Users, roles and privileges views

Below the schemas, the structure tree of the shared browse views SHALL list "Users (n)", "Roles (n)" and "Privileges (n)" with the counts of the archive metadata response, each only when its count is above 0. Each SHALL show its complete list read-only in a data grid whose quick filter keeps the rows in which every entered word appears in a column, ignoring case.

#### Scenario: Tree entries
- **GIVEN** an app mounts the browse views at `/archives/a1` with a mocked API of `sfdboe.siard`'s data
- **WHEN** the tree is shown
- **THEN** after the schema's tables and views it shows `Users (2)`, `Roles (2)` and `Privileges (25)` in this order
- **AND** they link to `/archives/a1/users`, `/archives/a1/roles` and `/archives/a1/privileges`

#### Scenario: Empty lists have no entry
- **GIVEN** the mocked archive metadata has `userCount` 2, `roleCount` 0 and `privilegeCount` 1
- **WHEN** the tree is shown
- **THEN** it shows `Users (2)` and `Privileges (1)` and no roles entry

#### Scenario: Privileges table
- **GIVEN** the mocked privileges of `sfdboe.siard`
- **WHEN** the user selects `Privileges (25)`
- **THEN** the grid has the columns Type, Object, Grantor, Receiver, Option and Description and 25 rows
- **AND** selecting `Roles (2)` shows the rows `PM` and `BI`, each with admin `OE`

#### Scenario: Filter
- **GIVEN** the privileges table of `sfdboe.siard` is shown
- **WHEN** the user enters `pm` in the filter field
- **THEN** exactly 8 rows remain, each with receiver `PM`, and no further API request is made
- **AND** when the filter field is emptied, all 25 rows are shown again

#### Scenario: Filter with several words
- **GIVEN** the privileges table of `sfdboe.siard` is shown
- **WHEN** the user enters `pm references` in the filter field
- **THEN** exactly 1 row remains: type `REFERENCES`, object `OE.PRODUCT_INFORMATION`, receiver `PM`

#### Scenario: Filter without match
- **GIVEN** the privileges table is shown
- **WHEN** the user enters `xyz` in the filter field
- **THEN** the grid shows no row and the text `No results found.`

#### Scenario: Archive no longer open
- **GIVEN** the browse views are mounted at `/archives/a1/privileges`
- **WHEN** the privileges request is answered 404
- **THEN** the views show the message that the archive is not or no longer open and no privilege row is shown

#### Scenario: Session lost
- **GIVEN** the browse views are mounted with a host callback for a lost session
- **WHEN** the privileges request is answered 401
- **THEN** the callback is called once and no privilege row is shown

#### Scenario: Language
- **GIVEN** the interface language is German
- **WHEN** the tree and the privileges table of `sfdboe.siard` are shown
- **THEN** the tree shows `Rollen (2)`, the receiver column is labelled `Empfänger`, and no label shows a raw translation key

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
- **THEN** the heading is `Type TUDTS` and the page shows category `udt` and a table of 3 attributes, `SOUND` with type `BLOB`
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

### Requirement: Schema page

Selecting a schema's name in the structure tree SHALL open the schema page without expanding any group: the schema's name and description, and one link per group the schema has, in tree order, labelled with the group's name and count and opening that group's overview.

#### Scenario: Schema page
- **GIVEN** an app mounts the browse views at `/archives/a1` with a mocked API of `sample.siard`'s data
- **WHEN** the user selects `SampleSchema` in the tree
- **THEN** the heading is `Schema SampleSchema` and the page shows an empty description, and the links `Types (3)`, `Tables (2)`, `Routines (2)` and `Views (2)` in this order, pointing to `/archives/a1/schemas/0/types`, `.../tables`, `.../routines` and `.../views`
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

A view's page SHALL show its fields original query, standard query, number of records and description, and a read-only grid of its columns (position, name, type, cardinality) with the quick filter of the other metadata grids. Both queries SHALL be shown in full as multi-line blocks, like a routine's source. Missing values SHALL be shown empty.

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

### Requirement: Kind of a detail page

The page of a schema, table, view, column, type, attribute, routine or parameter SHALL name its kind in its heading: a caption with the kind above the name, read together as one heading (for example `Table TSIMPLE`), in the interface language. The name SHALL not be repeated as a field. The records page SHALL show "Records" above its table's name. Overview pages SHALL keep their title without a kind caption.

#### Scenario: Kind in the heading
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user opens, one after the other, `SampleSchema`, `TSIMPLE`, its column `CINTEGER`, `VIEW2`, `TUDTS`, its attribute `SOUND`, `compare` and its parameter `s1`
- **THEN** the level-2 heading is, in turn, `Schema SampleSchema`, `Table TSIMPLE`, `Column CINTEGER`, `View VIEW2`, `Type TUDTS`, `Attribute SOUND`, `Routine compare` and `Parameter s1`

#### Scenario: Name only in the heading
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user opens, one after the other, the pages of the scenario "Kind in the heading"
- **THEN** no page shows a field labelled with the object's name (`Name of the schema`, `Name of the table`, `Column name`, `View name`, `Type name`, `Attribute name`, `Routine name`, `Parameter name`)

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

A table's page SHALL show its number of records and description and a read-only grid of its columns (position, name, type) with the filter field of the other metadata grids, and no records. "Columns (n)" below the table SHALL open the same page; a missing description SHALL be shown empty.

#### Scenario: Table page
- **GIVEN** the browse views with a mocked API of `sample.siard`'s data
- **WHEN** the user selects `TSIMPLE`
- **THEN** the heading is `Table TSIMPLE` and the page shows the number of records `4` and the description `Sample table with all predefined SQL data types`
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

"Records (n)" below a table SHALL open the records page at `.../tables/{t}/records`: "Records" above the table's name as its heading, the number of records, the search and the records grid paged on the server, as the requirement "Shared browse views" describes. A table without records SHALL have no "Records" entry.

#### Scenario: Records page
- **GIVEN** the tree of `sample.siard` with `TSIMPLE` expanded
- **WHEN** the user selects `Records (4)`
- **THEN** the address is `/archives/a1/schemas/0/tables/0/records`, the level-2 heading is `Records TSIMPLE`, no field repeats the table name, the number of records `4` is shown, and the grid shows 4 rows

#### Scenario: Records request fails
- **GIVEN** the browse views are mounted at `/archives/a1/schemas/0/tables/0/records`
- **WHEN** the rows request is answered 404
- **THEN** the views show the message that the archive is not or no longer open and no row remains visible

#### Scenario: Session lost
- **GIVEN** the browse views are mounted at `/archives/a1/schemas/0/tables/0/records` with a host callback for a lost session
- **WHEN** the rows request is answered 401
- **THEN** the callback is called once and no row data is shown

### Requirement: Column page

Each column below "Columns (n)" of a table or view SHALL open its page with the desktop column form's fields but the name: position, LOB folder, MIME type, SQL type, UDT schema, UDT name, original type, allows null, default value, cardinality and description. The LOB folder SHALL be shown as text, as the archive stores it, and never opened. Missing values SHALL be shown empty. "Columns (n)" below a view SHALL open the view page.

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

### Requirement: Structure-only mode without records

The shared browse views SHALL offer a structure-only mode, chosen by the host app, for an archive that holds metadata but no table data. In it, the structure tree SHALL show no "Records (n)" node and no rows SHALL be requested. The tables overview and a table's page SHALL show the number of records from the metadata, as in the normal mode and as the desktop's preview does. Everything else SHALL behave as in the normal mode.

#### Scenario: Table page lists columns and the number of records
- **GIVEN** the browse views mounted in structure-only mode for `sample.siard` with a mocked API of its fixture data
- **WHEN** the user selects the table `TSIMPLE`
- **THEN** the table's page lists `TSIMPLE`'s columns, its description and the number of records `4`
- **AND** no "Records (n)" node is shown and no rows request is made

#### Scenario: Tables overview with the number of records
- **GIVEN** the browse views in structure-only mode
- **WHEN** the user opens a schema's "Tables (n)" overview
- **THEN** the grid has the columns row, table name, columns and records

#### Scenario: Normal mode unchanged
- **GIVEN** the browse views mounted without structure-only mode for `sample.siard`
- **WHEN** the user selects the table `TSIMPLE`
- **THEN** the number of records `4` is shown as before

#### Scenario: Session lost in structure-only mode
- **GIVEN** the browse views in structure-only mode show a table
- **WHEN** a request is answered 401
- **THEN** the views report it to the host app through the callback and show no structure

### Requirement: The file name is the structure tree's title

Above the structure tree, the shared browse views SHALL show the archive file's name from the archive metadata response (`fileName`, without its folder) as the tree's title, and SHALL use it as the accessible name of the tree's navigation region. The tree's top node SHALL stay the database name. A long name SHALL wrap inside the tree's pane. Until the archive response has arrived, or when it failed, no title SHALL be shown.

#### Scenario: Title above the tree
- **GIVEN** an app mounts the browse views for `sample.siard`
- **WHEN** the archive response has arrived
- **THEN** the text `sample.siard` is shown above the structure tree, and the tree's navigation region has the accessible name `sample.siard`
- **AND** the tree's top node is `Sample Database`

#### Scenario: Long file name at 360 px
- **GIVEN** the local app shows a copy of `sample.siard` whose file name has 80 characters, in a window 360 px wide
- **WHEN** the archive page is shown
- **THEN** the whole name is visible, wrapped over several lines, and the page's `scrollWidth` is at most 360 px

#### Scenario: Archive not open
- **GIVEN** an app mounts the browse views for an archive id
- **WHEN** the archive request is answered 404
- **THEN** no tree title is shown, and the views show the message that the archive is not or no longer open

#### Scenario: Title without a session
- **GIVEN** an app mounts the browse views and its session is no longer valid
- **WHEN** the archive request is answered 401
- **THEN** the views report it to the host app through a callback, and neither a tree title nor any other archive data is shown

### Requirement: Another archive starts without the previous archive's errors

When a host app moves the browse views to another archive id without leaving them, for example after Save as, the views SHALL show the new archive and SHALL NOT keep an error message of the previous archive.

#### Scenario: Save as after a load error
- **GIVEN** the browse views for archive `a1` show "The archive content could not be loaded.", because a request of `a1` failed while a save held the archive
- **WHEN** the host app moves them to archive `a2`, the copy written by Save as
- **THEN** the views show `a2`'s content, without the error message

#### Scenario: The new archive is not open
- **GIVEN** the browse views for archive `a1` show "The archive content could not be loaded."
- **WHEN** the host app moves them to archive `a2`, whose archive request is answered 404
- **THEN** the views show the message that the archive is not or no longer open, and neither the load error nor any data of `a1`

#### Scenario: The new archive without a session
- **GIVEN** the browse views for archive `a1` show "The archive content could not be loaded."
- **WHEN** the host app moves them to archive `a2`, whose archive request is answered 401
- **THEN** the views report it to the host app through its callback, and show neither the load error nor any archive data

### Requirement: Table search shows the match

When the table search finds a match, the records page SHALL show the page that contains its row, highlight the row without selecting it in the grid (so that copying is not affected, see "Copying a cell's text"), mark the matching cell and, once that page's rows are shown, scroll the grid so that the marked cell is visible, vertically and horizontally. Where the grid is narrower than the cell, the cell's left edge is shown.

#### Scenario: Match far down and to the right is scrolled into view
- **GIVEN** the local app shows the records of `customer` of `sfdbsakila.siard` in a window 360 px wide and 640 px high, where `DELVALLE` occurs only in row 597 (`last_name`, column 3, and `email`, column 4)
- **WHEN** the user searches `DELVALLE` and chooses "Next"
- **THEN** the grid shows page 6 and the cell of row 597, column 3 is marked, its whole height lies inside the grid's visible area below the column headers, and its left edge is in view (the grid is narrower than the column there)

#### Scenario: Match on the page already shown
- **GIVEN** the records of `customer` are shown on page 1 and the grid is scrolled to its top
- **WHEN** the user searches `WILSON` (row 7, columns 3 and 4) and chooses "Next"
- **THEN** no rows request is made for another page, and the cell of row 7, column 3 is marked and scrolled into view as in the scenario above

#### Scenario: Search answered 401
- **GIVEN** a table's records are shown
- **WHEN** the user searches and the search request is answered 401
- **THEN** the views report it to the host app through the callback, show no row data and mark no cell
- **AND** no launch token appears in the address bar or in any request

### Requirement: Copying a cell's text

The records grid SHALL copy the focused cell's text to the clipboard when the user presses Ctrl+C (Cmd+C on macOS), as the cell shows it: a shortened text with its "…", a large-object cell as its size text, an empty cell as nothing, without quotes. A shown search match SHALL NOT change what is copied. Text the user selected with the mouse is copied as selected.

#### Scenario: Copy a text cell
- **GIVEN** a table's records are shown and the cell of row 2, column 1 holds `r2`
- **WHEN** the user clicks that cell and presses Ctrl+C
- **THEN** the clipboard holds exactly `r2`

#### Scenario: Copy while a match is shown
- **GIVEN** the search has marked the cell of row 7, column 3
- **WHEN** the user clicks the cell of row 8, column 1 and presses Ctrl+C
- **THEN** the clipboard holds the text of that cell only, not the match row

#### Scenario: Copy a shortened text and a large object
- **GIVEN** a cell holds a text shortened to 4096 characters and another cell a large object of 2048 bytes
- **WHEN** the user copies each of them with Ctrl+C
- **THEN** the clipboard holds the 4096 characters followed by "…", and then `2048 bytes`

#### Scenario: Copy text selected with the mouse
- **GIVEN** the user has selected part of a cell's text with the mouse
- **WHEN** the user presses Ctrl+C
- **THEN** the clipboard holds the selected text, as the browser copies it

#### Scenario: Nothing to copy without a session
- **GIVEN** a table's records page is opened
- **WHEN** the rows request is answered 401
- **THEN** the views report it to the host app through the callback and show no row data, so no cell can be copied
- **AND** no launch token appears in the address bar or in any request

### Requirement: Next steps through every matching cell

"Next" SHALL go to the next matching cell: first the further matching columns of the current match's row, left to right, without a request, then the first matching column of the next row with a match. The view starts a search only when it has no known next match.

#### Scenario: Two matches in one row
- **GIVEN** a table's records are shown and the API answers a match in row 7 with `columns` `[3, 4]`
- **WHEN** the user chooses "Next" twice
- **THEN** the first marks the cell of row 7, column 3 and the second the cell of row 7, column 4
- **AND** exactly one search request was made

#### Scenario: Leaving the row
- **GIVEN** the cell of row 7, column 4 is marked, the last matching column of that row
- **WHEN** the user chooses "Next"
- **THEN** one search request with `afterRow=7` is made

#### Scenario: Next answered 401
- **GIVEN** the cell of row 7, column 4 is marked
- **WHEN** the user chooses "Next" and the search request is answered 401
- **THEN** the views report it to the host app through the callback and show no row data
- **AND** no launch token appears in the address bar or in any request

### Requirement: Previous revisits matches found with Next

"Previous" SHALL go back to the matching cell visited before the current one with Next, without a request; Shift+Enter in the search field does the same. The view remembers at most 1000 visited cells and drops the oldest first. "Next" after "Previous" moves forward through the remembered cells before it searches. Previous never searches rows above the current match.

#### Scenario: Back and forward without requests
- **GIVEN** Next has visited row 7 columns 3 and 4 and then row 12 column 1
- **WHEN** the user chooses "Previous" twice, presses Shift+Enter in the search field once more, and then chooses "Next" twice
- **THEN** the marked cells are, in order, row 7 column 4, row 7 column 3, row 7 column 3 (nothing further back), row 7 column 4 and row 12 column 1
- **AND** no search request was made after the one that found row 12

#### Scenario: Previous after paging away
- **GIVEN** Next has visited row 300 and then row 750 of `payment`, and the user has gone to page 3
- **WHEN** the user chooses "Previous"
- **THEN** the page containing row 300 is shown and its matching cell is marked
- **AND** no search request is made

#### Scenario: Nothing to go back to
- **GIVEN** a table's records are shown and no match was visited yet, or the oldest remembered match is marked
- **WHEN** the user points at or focuses "Previous"
- **THEN** "Previous" is disabled and its tooltip reads "No earlier match to go back to. Previous only revisits matches found with Next."
- **AND** choosing it or pressing Shift+Enter changes nothing and makes no request

#### Scenario: Previous enabled
- **GIVEN** Next has visited two matches
- **WHEN** the user points at or focuses "Previous"
- **THEN** its tooltip reads "Back to the previous match found with Next"

#### Scenario: Previous during a running search
- **GIVEN** Next has visited row 7 and row 12, and a search after row 12 is running with its progress line shown
- **WHEN** the user chooses "Previous"
- **THEN** the search ends without a further request, the cell of row 7 is marked and the status line shows its match text ("Match in row 8, column …")

#### Scenario: At most 1000 remembered matches
- **GIVEN** Next has visited 1001 matching cells, one per row, in rows 0 to 1000
- **WHEN** the user chooses "Previous" 1000 times
- **THEN** the cell of row 1 is marked and "Previous" is disabled

#### Scenario: Previous after a lost session
- **GIVEN** Next has visited two matches and a later request was answered 401
- **WHEN** the views show the session state
- **THEN** no row data, no marked cell and no "Previous" history are shown
- **AND** no launch token appears in the address bar or in any request

### Requirement: Table search shows its progress and can be stopped

While a search has not ended after 0.5 seconds, a status line below the search field SHALL show "Searching from row {first} ... now at row {current} of {total}" with a "Stop" button. Stop ends the search and shows "Stopped at row {current}: no match from row {first}." with "Continue" and a close button (x). Row numbers count from 1, in the interface language's format; {current} is never before the search's start. The empty line keeps its height, so the grid does not move.

#### Scenario: Progress and stop
- **GIVEN** the records of `payment` (16049 rows) are shown, the current match is in row 749, and the API answers each search request after 0.4 seconds with `found: false, complete: false` and a `nextRow` 5000 further on
- **WHEN** the user chooses "Next" and, once the line reads "Searching from row 751 ... now at row 10,750 of 16,049", chooses "Stop"
- **THEN** the line reads "Stopped at row 10,750: no match from row 751." with "Continue" and a close button whose tooltip is "Don't continue this search"
- **AND** no further search request is made and "Next" is enabled

#### Scenario: Stop before the first answer
- **GIVEN** the records of `payment` are shown on page 6 (rows 501 to 600) and the API answers each search request after 2 seconds
- **WHEN** the user searches, and chooses "Stop" once the line reads "Searching from row 501 ... now at row 501 of 16,049"
- **THEN** the line and the live region read "Stopped at row 501, before any rows were searched."
- **AND** when the search had instead reached the end of the table and continued from the beginning, the line reads "Stopped at row 1: no match from row 501."

#### Scenario: The grid stays in place
- **GIVEN** the local app shows the records of `customer` of `sfdbsakila.siard` in a window 1280 px wide and 800 px high, with an empty status line
- **WHEN** the user searches a value that occurs nowhere and the line reads "No match in the table."
- **THEN** the top of the grid is where it was before the search

#### Scenario: Continue and Next resume where the search stopped
- **GIVEN** the search above was stopped at row 10,750 and the grid still shows the page of row 749
- **WHEN** the user chooses "Continue", or instead chooses "Next"
- **THEN** in both cases the next search request has `afterRow=10749`

#### Scenario: Paging keeps the stopped search
- **GIVEN** the search above was stopped at row 10,750
- **WHEN** the user goes to page 3 and then chooses "Continue"
- **THEN** the next search request has `afterRow=10749` and "Previous" still goes back to row 749

#### Scenario: Next from another page drops the stopped search
- **GIVEN** the search above was stopped at row 10,750
- **WHEN** the user goes to page 3 and chooses "Next"
- **THEN** the next search request has `afterRow=199`, the stopped line is gone and "Previous" is disabled

#### Scenario: Close the stopped line
- **GIVEN** the search above was stopped
- **WHEN** the user chooses the close button
- **THEN** the status line shows the current match's text again, without "Continue", and the marked cell and "Previous" are unchanged

#### Scenario: Quick search shows no progress
- **GIVEN** the API answers a search request after 0.1 seconds with a match
- **WHEN** the user chooses "Next"
- **THEN** no "Searching" line is shown at any time

#### Scenario: Archive closed in another tab during a search
- **GIVEN** a search is running
- **WHEN** the archive is closed in another tab and the next search request is answered 404
- **THEN** the views show the message that the archive is not or no longer open, the status line is gone and no rows remain visible

#### Scenario: Window regains focus
- **GIVEN** a match is marked and a stopped search is shown
- **WHEN** the window regains focus and the records are reloaded
- **THEN** the marked cell, the stopped line and "Previous" are unchanged

#### Scenario: Search stopped by a lost session
- **GIVEN** a search is running
- **WHEN** the next search request is answered 401
- **THEN** the views report it to the host app through the callback, show no row data and no status line
- **AND** no launch token appears in the address bar or in any request

### Requirement: Table search continues from the beginning

When a search reaches the end of the table, it SHALL continue from row 1 without asking, showing "Continued from the beginning ... now at row {current} of {total}", and end where it started: with the match it finds, then showing "Match in row {row}, column {name}, found after continuing from the beginning", or with "No other match in the table." ("No match in the table." when it did not start after a match).

#### Scenario: Match before the starting point
- **GIVEN** the current match is in row 749 of `payment`, and the API answers a search after row 749 with `found: false, complete: true` and one from row 0 with a match in row 20
- **WHEN** the user chooses "Next"
- **THEN** the second search request has `afterRow=-1` and `untilRow=749`, row 20 is marked, and the line and the live region read "Match in row 21, column customer_id, found after continuing from the beginning", also when the search from row 0 answered within 0.5 seconds

#### Scenario: No other match
- **GIVEN** the current match is the only one, in row 749, column 1
- **WHEN** the user chooses "Next"
- **THEN** after the search from row 0 with `untilRow=749` answers `complete: true`, the line reads "No other match in the table." and no further request is made

#### Scenario: No match at all
- **GIVEN** page 3 of `payment` is shown without a match and the term occurs nowhere
- **WHEN** the user chooses "Next"
- **THEN** the searches cover rows 200 to the end and then 0 to 199 (`untilRow=200`), and the line reads "No match in the table."

#### Scenario: Wrapped search answered 401
- **GIVEN** a search has continued from the beginning
- **WHEN** its next request is answered 401
- **THEN** the views report it to the host app through the callback and show no row data and no status line
- **AND** no launch token appears in the address bar or in any request

### Requirement: Where the table search starts and when it starts over

"Next" SHALL search after the current match while the grid shows its page, and otherwise from the first row of the page shown. The current match, "Previous" and the status line SHALL be cleared when the term or the match-case option changes, another table or archive is shown (also after Save as), the page is reloaded, or Next starts from another page. Changing the page alone clears nothing.

#### Scenario: Next from the page shown
- **GIVEN** the records of `payment` are shown on page 500 and no match is marked
- **WHEN** the user searches and chooses "Next"
- **THEN** the first search request has `afterRow=49899`

#### Scenario: Changes that start over
- **GIVEN** Next has visited two matches in `payment`
- **WHEN** the user changes the term, or the match-case option, or selects another table and comes back, or Save as opens the copy and the user shows the same table there, or the page is reloaded
- **THEN** in each case no cell is marked, the status line is empty and "Previous" is disabled

#### Scenario: Paging alone keeps the search
- **GIVEN** Next has visited two matches, the second in row 7
- **WHEN** the user goes to page 3 and back to page 1
- **THEN** the cell of row 7 is still marked and "Previous" still goes back to the first match

#### Scenario: Start over after a lost session
- **GIVEN** Next has visited two matches and the session is lost (a request answered 401)
- **WHEN** the views show the session state
- **THEN** no marked cell, no status line and no history remain
- **AND** no launch token appears in the address bar or in any request

### Requirement: Table search is announced to screen readers

The search SHALL announce each change of its state through a polite live region: "Searching" once when the progress line appears, "Match in row {row}, column {name}" for each match (with ", found after continuing from the beginning" after a wrap), "Continued from the beginning", "Stopped at row {current}" and the end texts. Progress updates of the row numbers SHALL NOT be announced.

#### Scenario: Match announced
- **GIVEN** the records of `customer` are shown with a mocked API that answers a match in row 7 with `columns` `[3, 4]`
- **WHEN** the user chooses "Next"
- **THEN** the live region holds "Match in row 8, column last_name"

#### Scenario: Progress not announced
- **GIVEN** a search runs over three requests that each end their budget
- **WHEN** the progress line changes twice
- **THEN** the live region changed once, to "Searching"

#### Scenario: Lost session ends announcements
- **GIVEN** a search is running
- **WHEN** a search request is answered 401
- **THEN** the live region holds no match or progress text
- **AND** no launch token appears in the address bar or in any request
