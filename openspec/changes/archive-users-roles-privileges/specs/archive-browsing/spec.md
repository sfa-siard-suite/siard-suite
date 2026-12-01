## MODIFIED Requirements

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

## ADDED Requirements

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
