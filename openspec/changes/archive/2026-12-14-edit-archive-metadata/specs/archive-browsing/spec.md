# Spec Delta

## MODIFIED Requirements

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
