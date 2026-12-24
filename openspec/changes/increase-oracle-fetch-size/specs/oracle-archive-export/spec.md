# Spec Delta

## ADDED Requirements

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
