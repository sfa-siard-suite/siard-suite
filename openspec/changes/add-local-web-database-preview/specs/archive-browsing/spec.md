# Spec Delta

## ADDED Requirements

### Requirement: Structure-only mode of the shared browse views

The shared browse views SHALL offer a structure-only mode, chosen by the host app, for an archive that holds metadata but no table data. In it, the tables overview SHALL omit the rows column, and a table's page SHALL show its description and a read-only grid of its columns (position, name, type, nullable, description) instead of the row count, search and data grid, and SHALL request no rows. Everything else SHALL behave as in the normal mode.

#### Scenario: Table page lists columns
- **GIVEN** the browse views mounted in structure-only mode for `sample.siard` with a mocked API of its fixture data
- **WHEN** the user selects the table `TSIMPLE`
- **THEN** a grid lists `TSIMPLE`'s columns with position, name, type, nullable and description
- **AND** no row count, search field or data grid is shown and no rows request is made

#### Scenario: Tables overview without rows
- **GIVEN** the browse views in structure-only mode
- **WHEN** the user opens a schema's "Tables (n)" overview
- **THEN** the grid has the columns row, table name and columns and no rows column

#### Scenario: Normal mode unchanged
- **GIVEN** the browse views mounted without structure-only mode for `sample.siard`
- **WHEN** the user selects the table `TSIMPLE`
- **THEN** the row count `4` and the data grid are shown as before

#### Scenario: Session lost in structure-only mode
- **GIVEN** the browse views in structure-only mode show a table
- **WHEN** a request is answered 401
- **THEN** the views report it to the host app through the callback and show no structure
