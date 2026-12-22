# Spec Delta

## Purpose

Defines how SIARD Suite exports primary data from an Oracle database, so that the archive holds exactly the rows the source tables hold.

## ADDED Requirements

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
