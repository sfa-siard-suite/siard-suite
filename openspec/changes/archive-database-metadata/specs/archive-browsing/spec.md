## MODIFIED Requirements

### Requirement: Archive metadata

`GET /api/archives/{archiveId}` SHALL return 200 with the archive's `dbName`, `description`, `dataOwner`, `dataOriginTimespan`, `archiver`, `archiverContact`, `archivalDate`, `version`, `databaseProduct`, `connection`, `databaseUser`, `lobFolder` and the list of its schemas (`index`, `name`). A field the archive does not contain SHALL be `null`.

#### Scenario: Metadata of the sample archive
- **GIVEN** the fixture `sample.siard` is open in the caller's scope
- **WHEN** `GET /api/archives/{archiveId}` is requested
- **THEN** the response status is 200 with content type `application/json`
- **AND** `dbName` is `Sample Database`, `archiver` is `Hartwig Thomas` and `archivalDate` is `2018-02-01`
- **AND** `databaseProduct` is `Fictitious SIARD database`, `connection` is `jdbc:siard:sample` and `databaseUser` is `SampleUser`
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

### Requirement: Database metadata view

The structure tree of the shared browse views SHALL start with the archive's database name, linking to the views' mount point (e.g. `/archives/{archiveId}`). At that address the views SHALL show the metadata fields of the archive metadata response, except `schemas`, read-only and labelled in the interface language.

#### Scenario: Metadata is the start page
- **GIVEN** an app mounts the browse views for `sample.siard` at `/archives/a1` with a mocked API of its fixture data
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
- **GIVEN** the metadata view is shown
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
