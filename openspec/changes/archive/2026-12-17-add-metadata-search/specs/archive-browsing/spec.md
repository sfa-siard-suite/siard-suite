## REMOVED Requirements

### Requirement: Structure-only mode of the shared browse views

**Reason**: The mode hid the tables' number of records, which the desktop's preview shows and which the preview counts anyway while loading the structure (design D10 of `add-metadata-search`); the scenario names of the old block describe the hidden count.
**Migration**: Replaced by "Structure-only mode without records", which keeps the mode and its host-app flag and shows the number of records; host apps need no change.

## ADDED Requirements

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
