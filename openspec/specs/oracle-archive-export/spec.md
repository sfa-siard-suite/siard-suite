# oracle-archive-export Specification

## Purpose

Defines how SIARD Suite exports primary data from an Oracle database, so that the archive holds exactly the rows the source tables hold.

## Requirements

### Requirement: Every row of an Oracle table is archived
When archiving an Oracle table, the system SHALL write every row the table's query returns to the archive. The number of rows written SHALL NOT be limited by a 32-bit row counter, so tables with more than 2'147'483'647 rows are archived completely.

#### Scenario: Table rows are archived completely
- **GIVEN** an Oracle table with 3 rows
- **WHEN** the CLI `archive` command archives the schema
- **THEN** the command exits with code 0
- **AND** the table's XML file in the archive holds 3 `<row>` elements
- **AND** `SIARD.xml` declares `<rows>3</rows>` for the table
- **AND** the log's transfer summary reports `Total: 3 records`

#### Scenario: Result set with more than 2^31−1 rows is read completely
- **GIVEN** an Oracle query that returns 2'500'000'000 rows (a cross join of two 50'000-row generators)
- **WHEN** the Oracle JDBC layer of SIARD Suite reads the result set with fetch size 10'000 until `next()` returns false
- **THEN** it has read 2'500'000'000 rows, not the largest multiple of the fetch size below 2'147'483'647 (2'147'480'000)

#### Scenario: Wrong credentials do not leak into the output
- **GIVEN** an Oracle database and a password that the database rejects
- **WHEN** the CLI `archive` command tries to archive it with that password
- **THEN** the command exits with a non-zero code and reports the login failure
- **AND** neither the command output nor the application log contains the password

### Requirement: Oracle connections use the wrapper while the native driver stays registered
SIARD Suite SHALL open every Oracle connection (CLI, desktop app, local web agent) through its Oracle wrapper driver. It SHALL NOT deregister the native Oracle driver from the JDBC `DriverManager`, because the native driver shuts down its timeout timers when it is deregistered.

#### Scenario: Wrapper connection from every component
- **GIVEN** an Oracle database
- **WHEN** the CLI `archive` command, the desktop app or the local web agent's database preview opens a connection to it
- **THEN** the connection is a SIARD Oracle wrapper connection
- **AND** `SELECT 1 FROM DUAL` on it returns 1

#### Scenario: Native driver keeps working after the wrapper is loaded
- **GIVEN** the SIARD Oracle wrapper driver class is loaded
- **WHEN** two wrapper connections are opened one after the other and each runs `SELECT 1 FROM DUAL` with a query timeout of 10 seconds
- **THEN** the native Oracle driver is still listed by `DriverManager.getDrivers()`
- **AND** both queries return 1 without an error

#### Scenario: Rejected password through the wrapper
- **GIVEN** an Oracle database and a password that the database rejects
- **WHEN** a wrapper connection is opened with that password
- **THEN** an `SQLException` with `ORA-01017` is thrown
- **AND** its message does not contain the password

### Requirement: Oracle rows are fetched in batches of 1'000
SIARD Suite SHALL fetch 1'000 rows per round trip when it reads an Oracle table without LONG or LONG RAW columns, unless the caller that opens the connection sets another fetch size. The batch size SHALL NOT change the archived content.

#### Scenario: Archiving a table needs one fetch per 1'000 rows
- **GIVEN** an Oracle table with 10'000 rows and one `CHAR(1)` column
- **WHEN** the CLI `archive` command archives the schema
- **THEN** the command exits with code 0
- **AND** the table's XML file in the archive holds 10'000 `<row>` elements
- **AND** the database reports at most 15 fetches for the table's SELECT statement (`V$SQL.FETCHES`; 100 rows per fetch would need at least 100)

#### Scenario: Large object and LONG values stay with their row across batches
- **GIVEN** an Oracle table with 2'500 rows with an ID, a CLOB and a BLOB of 5'000 characters and bytes, each derived from the ID, and a second table with 2'500 rows with an ID and a LONG value of 5'000 characters derived from the ID
- **WHEN** the CLI `archive` command archives the schema
- **THEN** the command exits with code 0
- **AND** the archive holds 2'500 rows for each table
- **AND** the CLOB, BLOB and LONG value of every row equal the values derived from that row's ID

#### Scenario: Fetch size set by the caller is kept
- **GIVEN** connection properties with `defaultRowPrefetch` set to `7`
- **WHEN** a connection is opened with them through the SIARD Oracle wrapper driver
- **THEN** a statement created on the connection reports a fetch size of 7

#### Scenario: Rejected password with the default fetch size
- **GIVEN** an Oracle database, a password that the database rejects and no fetch size in the connection properties
- **WHEN** a connection is opened through the SIARD Oracle wrapper driver
- **THEN** an `SQLException` with `ORA-01017` is thrown
- **AND** its message does not contain the password
