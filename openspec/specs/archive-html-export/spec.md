# archive-html-export Specification

## Purpose

Exports selected tables of a SIARD archive as self-contained HTML files with their large objects to a folder, so that the data can be viewed in a browser, by SIARD Suite users who want a better view of it as well as by people without SIARD Suite. Used by the desktop app and the local web app alike.

## Requirements

### Requirement: Export folder layout

An export of selected tables to a target folder SHALL write, for each table, `<target>/<schema>/<table>.html` and that table's LOB files below `<target>/<schema>/<table>/`. Only the selected tables SHALL be written, each identified by schema and table name.

#### Scenario: One table of sample.siard
- **GIVEN** `sample.siard` and an empty target folder
- **WHEN** the table `TSIMPLE` of the schema `SampleSchema` is exported
- **THEN** the target contains `SampleSchema/TSIMPLE.html` and LOB files only below `SampleSchema/TSIMPLE/`
- **AND** no other file or folder is created in the target

#### Scenario: Same table name in two schemas
- **GIVEN** an archive with a table `customer` in the schemas `A` and `B`, and an empty target folder
- **WHEN** only `A.customer` is exported
- **THEN** the target contains `A/customer.html` and no folder `B`
- **WHEN** both tables are exported into another empty folder
- **THEN** it contains `A/customer.html` and `B/customer.html`, each with its own table's rows

#### Scenario: Unknown table is rejected
- **WHEN** an export names a schema or table the archive does not have
- **THEN** the export fails naming the unknown table and writes no file

### Requirement: File names valid on every platform

Schema and table names SHALL be turned into file and folder names that are valid on Windows, macOS and Linux: characters not allowed on Windows (`< > : " / \ | ? *`, control characters) are replaced with `_`, trailing dots and spaces are removed, and a reserved Windows name (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`, also with an extension) gets a `_` appended. Two names that become equal (ignoring case) SHALL get the suffixes `_2`, `_3`, … in archive order.

#### Scenario: Table name with forbidden characters
- **GIVEN** an archive with a table `a:b?` in schema `S`
- **WHEN** the table is exported
- **THEN** its page is `S/a_b_.html` and its LOB folder is `S/a_b_/`
- **AND** the page's heading still shows the table name `a:b?`

#### Scenario: Reserved and clashing names
- **GIVEN** an archive with the tables `CON`, `x/y` and `x_y` in schema `S`
- **WHEN** all three are exported
- **THEN** the pages are `S/CON_.html`, `S/x_y.html` and `S/x_y_2.html`

#### Scenario: Names differing only in case
- **GIVEN** an archive with the tables `Customer` and `CUSTOMER` in schema `S`
- **WHEN** both are exported
- **THEN** the pages are `S/Customer.html` and `S/CUSTOMER_2.html`, also on a case-sensitive file system

#### Scenario: Name cannot leave the target folder
- **GIVEN** an archive with a schema named `..` and a table named `../../evil`
- **WHEN** the table is exported to the target folder `T`
- **THEN** every written file lies below `T`

### Requirement: Table page content

Each table page SHALL be a UTF-8 HTML document with the table name as title and heading, the table's description, and an HTML table with one header cell per column (the column name) and one row per record in archive order, each cell showing the value as stored, as the archive browse views convert it.

#### Scenario: Rows and columns of TSIMPLE
- **GIVEN** `sample.siard`
- **WHEN** `SampleSchema.TSIMPLE` is exported
- **THEN** `TSIMPLE.html` has as many header cells as the table has columns, named as in the metadata, and as many data rows as the table's number of records
- **AND** a boolean cell reads `true` or `false`, not a translation

#### Scenario: Empty table
- **GIVEN** a table with 0 records
- **WHEN** it is exported
- **THEN** its page has the header row and no data row

### Requirement: Archive text is escaped

Every text taken from the archive (values, column names, table name, description, LOB file names) SHALL be written HTML-escaped, so that it is shown as text and never interpreted as markup or script by a browser.

#### Scenario: Markup in a value
- **GIVEN** an archive whose table has a cell value `<script>alert(1)</script> & a < b`
- **WHEN** the table is exported and the page is parsed as HTML
- **THEN** the page contains no `script` element and the cell's text is exactly `<script>alert(1)</script> & a < b`

#### Scenario: Markup in metadata
- **GIVEN** an archive whose table description is `<img src=x onerror=alert(1)>` and a column named `<b>`
- **WHEN** the table is exported and the page is parsed as HTML
- **THEN** the page contains no `img` and no `b` element, and the description and header cell show those texts literally

### Requirement: Large objects inside the archive

A LOB stored inside the archive SHALL be copied unchanged into the table's LOB folder, at its path below the table's folder in the archive, and its cell SHALL link to that file by a relative link. Text LOBs SHALL be written in UTF-8 on every platform. A LOB whose path would lie outside the table's LOB folder SHALL fail the export and SHALL NOT be written.

#### Scenario: Binary and text LOBs of sample.siard
- **GIVEN** `sample.siard`
- **WHEN** `SampleSchema.TSIMPLE` is exported
- **THEN** each LOB cell links to a file below `SampleSchema/TSIMPLE/` by a relative link, and that file exists
- **AND** each binary LOB file has the same bytes as in the archive and each text LOB file has the same characters, encoded in UTF-8

#### Scenario: LOB path leaving its folder
- **GIVEN** an archive whose LOB cell refers to `content/schema0/table0/../../../../evil.bin`
- **WHEN** the table is exported
- **THEN** the export fails naming the LOB's path and no file outside the table's LOB folder is written

### Requirement: Large objects outside the archive

A LOB stored outside the archive, in a LOB folder next to it or at a URL (`dlurlpathonly`), SHALL be shown in its cell by its file name as text, without a link. This also holds for a cell that has both a URL and a file stored in the archive. The export SHALL NOT read, open, copy or check the external file or the URL.

#### Scenario: External LOBs of sql2008.siard
- **GIVEN** `sql2008.siard`, whose column `CCLOB` of `TESTSCHEMA.TESTSIMPLETABLE` is stored in the external LOB folder `../lobs/`, which does not exist next to it
- **WHEN** that table is exported
- **THEN** the export succeeds and each external LOB cell shows its file name with no `a` element
- **AND** no file is accessed outside the archive and the target folder

#### Scenario: A URL next to a stored file is not opened
- **GIVEN** a crafted archive whose table schema allows `dlurlpathonly` and whose BLOB cell in `S.T` has a stored file and the URL of a local file outside the archive
- **WHEN** `S.T` is exported
- **THEN** the export succeeds and the cell shows the stored file's name with no `a` element
- **AND** the target's folder `S` contains only `T.html`

### Requirement: Existing files are never overwritten

Before writing anything, the export SHALL check each table's page and LOB folder (`<schema>/<table>.html`, `<schema>/<table>/`). If one already exists, the export SHALL fail naming that path and SHALL write nothing. Existing schema folders that hold neither SHALL be used.

#### Scenario: Page already exists
- **GIVEN** a target folder containing `SampleSchema/TSIMPLE.html` with the content `old`
- **WHEN** `SampleSchema.TSIMPLE` of `sample.siard` is exported to it
- **THEN** the export fails naming `SampleSchema/TSIMPLE.html`
- **AND** the file still contains `old` and no other file was created

#### Scenario: LOB folder already exists
- **GIVEN** a target folder containing an empty folder `SampleSchema/TSIMPLE/`
- **WHEN** `SampleSchema.TSIMPLE` is exported to it
- **THEN** the export fails naming `SampleSchema/TSIMPLE/` and no file is written

#### Scenario: Unrelated files stay
- **GIVEN** a target folder containing `notes.txt` and an empty `SampleSchema` folder
- **WHEN** `SampleSchema.TSIMPLE` is exported to it
- **THEN** the export succeeds and `notes.txt` is unchanged

#### Scenario: Target is not writable
- **GIVEN** a target folder the user may not write to
- **WHEN** an export to it starts
- **THEN** the export fails naming the folder and writes nothing

### Requirement: Tables of any size

The export SHALL write rows as it reads them, so its memory use does not grow with the size of a table.

#### Scenario: Table larger than the memory
- **GIVEN** a generated archive with one table whose exported page is at least three times larger than the maximum heap of the JVM running the export
- **WHEN** the table is exported
- **THEN** the export succeeds and the page has one data row per record

### Requirement: Progress and cancelling

The export SHALL report the rows done per table while it runs and SHALL stop at the next row when cancelled. When it is cancelled or fails, it SHALL delete every file and folder it created and leave everything else in the target as it was.

#### Scenario: Progress of TSIMPLE
- **GIVEN** `sample.siard`
- **WHEN** `SampleSchema.TSIMPLE` is exported with a progress listener
- **THEN** the listener's row counts rise from 0 to the table's number of records and the last report equals it

#### Scenario: Cancel deletes what was written
- **GIVEN** a target folder containing `notes.txt`
- **WHEN** an export of two tables is cancelled after the first table's page was written
- **THEN** the export ends as cancelled and the target contains only `notes.txt`

#### Scenario: Failure cleans up
- **GIVEN** an export of two tables whose second table has a LOB path leaving its folder
- **WHEN** the export runs
- **THEN** it fails and the first table's page and LOB folder are deleted again

### Requirement: Desktop export

The desktop's export dialog SHALL export the checked tables by schema and table name with this export, and SHALL show the desktop's error dialog with the export's message when the export fails, instead of its success dialog.

#### Scenario: Desktop export of one table
- **GIVEN** the desktop with `sample.siard` open and an empty folder chosen
- **WHEN** only `TSIMPLE` is checked and exported
- **THEN** the folder contains `SampleSchema/TSIMPLE.html` and the success dialog is shown

#### Scenario: Desktop export onto existing files
- **GIVEN** a folder that already contains `SampleSchema/TSIMPLE.html`
- **WHEN** the same table is exported to it from the desktop
- **THEN** the error dialog names `SampleSchema/TSIMPLE.html` and the file is unchanged

#### Scenario: Desktop error shows no foreign paths
- **GIVEN** an archive whose LOB path leaves its folder
- **WHEN** it is exported from the desktop
- **THEN** the error dialog names the LOB path from the archive and no file outside the chosen folder was written
