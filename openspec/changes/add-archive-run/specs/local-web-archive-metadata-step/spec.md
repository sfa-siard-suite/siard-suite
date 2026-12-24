# Spec Delta

## REMOVED Requirements

### Requirement: Choose the target file
**Reason**: It said that nothing is written after choosing a file, until the change that adds the writing.
**Migration**: Replaced by "Choose the target file and start", which keeps the suggested name, the confirmation and the cancelled choice.

## ADDED Requirements

### Requirement: Choose the target file and start

"Archive database" and "Save metadata only" SHALL each open the file chooser for saving a `.siard` file, with the database name as the suggested file name and characters not allowed in file names replaced by `_`. An existing file SHALL need confirmation. Choosing a file SHALL start a run of kind `full` or `metadata` with the entered values and open its page. If the start is refused, the page SHALL say why and keep every entered value.

#### Scenario: Suggested file name
- **GIVEN** the metadata page of the database `customers_db` with all mandatory fields filled
- **WHEN** the user activates "Archive database", or in another run "Save metadata only"
- **THEN** the file chooser opens with the file name `customers_db.siard`

#### Scenario: Database name with characters not allowed in file names
- **GIVEN** the metadata page of a database named `sales/2020:eu` with all mandatory fields filled
- **WHEN** the user activates "Archive database"
- **THEN** the suggested file name is `sales_2020_eu.siard`

#### Scenario: Choosing a file starts the run
- **GIVEN** the metadata page with data owner `City archive` and time of origin `1998-2020`, and the file chooser opened by "Archive database"
- **WHEN** the user chooses a file and confirms
- **THEN** one `POST /api/archive-runs` with kind `full`, that path and both values is sent, and the route is `/archive/run/{runId}`
- **AND** "Save metadata only" sends the same with kind `metadata`

#### Scenario: The agent refuses the start
- **GIVEN** a chosen folder for large objects that holds `public/customer/photo/`
- **WHEN** the user activates "Archive database" and chooses a file
- **THEN** the page says that `public/customer/photo` exists already, that there may be more such subfolders, and asks to choose another folder
- **AND** every entered value is unchanged

#### Scenario: Preview closed before the start
- **GIVEN** the metadata page with entered values, whose preview was closed by the idle timeout
- **WHEN** the start is answered 404
- **THEN** the page says that the connection to the database was closed and lists the entered values

#### Scenario: Waiting for the answer
- **GIVEN** a start that is not answered yet
- **WHEN** the user activates "Archive database" or "Save metadata only" again
- **THEN** both are disabled and only one request was sent

#### Scenario: Start without a session
- **GIVEN** the metadata page with entered values
- **WHEN** the start is answered 401
- **THEN** the localized missing-session message is shown and no entered value is displayed

#### Scenario: Cancelled file choice
- **GIVEN** the file chooser opened by "Archive database"
- **WHEN** the user cancels it
- **THEN** the metadata page is shown with every entered value unchanged

#### Scenario: Target chooser without a session
- **GIVEN** the metadata page with all mandatory fields filled and an agent that answers the file requests with 401
- **WHEN** the user activates "Archive database"
- **THEN** the file chooser shows the localized missing-session message and returns no file
