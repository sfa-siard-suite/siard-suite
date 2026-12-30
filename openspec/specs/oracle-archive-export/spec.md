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
