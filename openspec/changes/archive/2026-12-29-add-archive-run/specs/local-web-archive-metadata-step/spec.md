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
- **GIVEN** `sample.siard` open in SIARD Suite
- **WHEN** the user activates "Archive database" and chooses that file
- **THEN** the page says that the file is open in SIARD Suite and has to be closed first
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

### Requirement: Confirm replacing the folder for large objects

If the start is refused because the folder for this archive's large objects exists already, the page SHALL ask whether to replace it, naming its path and saying that the folder and everything in it will be deleted when the archiving is done. Replace SHALL send the same start again with the permission to replace the folder. Cancel SHALL start nothing and keep every entered value.

#### Scenario: Replace the folder
- **GIVEN** a start with the target `/data/mydb.siard` that is refused because `/data/mydb_lobs` exists
- **WHEN** the user activates Replace in the dialog that names `/data/mydb_lobs`
- **THEN** the same values are posted again with the permission to replace the folder, and the route is `/archive/run/{runId}`

#### Scenario: Keep the folder
- **GIVEN** the same dialog
- **WHEN** the user activates Cancel
- **THEN** no further request is sent, and the metadata page shows every entered value unchanged

#### Scenario: Saving only the metadata asks nothing
- **GIVEN** the metadata page with "Store large objects in a separate folder" checked
- **WHEN** the user starts "Save metadata only"
- **THEN** no question about the folder is asked

#### Scenario: Replace after the session was lost
- **GIVEN** the same dialog
- **WHEN** the user activates Replace and the request is answered 401
- **THEN** the localized missing-session message is shown, and neither the folder's path nor an entered value

## MODIFIED Requirements

### Requirement: Folder for large objects

"Archiving options" SHALL have the checkbox "Store large objects in a separate folder". Unchecked, a help text SHALL say that they are stored in the archive file. Checking it SHALL choose a folder next to the archive file without opening the file chooser. "Choose another folder" SHALL open it; the page SHALL then show the absolute path exactly as chosen, with Change and "Next to the archive file". Unchecking SHALL forget the folder. Nothing in a folder SHALL change.

#### Scenario: Help text says where large objects go
- **GIVEN** the metadata page in each of de, fr, it and en
- **WHEN** the checkbox is unchecked
- **THEN** the help text is shown below the checkbox, in English "Otherwise they are stored in the archive file.", and no raw translation key is displayed

#### Scenario: Folder next to the archive file
- **GIVEN** the metadata page with the checkbox unchecked
- **WHEN** the user checks "Store large objects in a separate folder"
- **THEN** the checkbox is checked, no file chooser opens and no request is sent
- **AND** the page shows "The folder will be created next to the archive file." with "Choose another folder", and the hint "If you move the archive, move this folder with it. Do not rename the folder."

#### Scenario: Chosen folder is shown with its path
- **GIVEN** the checked checkbox and an existing folder `/data/Large Objects`
- **WHEN** the user activates "Choose another folder", opens that folder in the file chooser and confirms
- **THEN** the page shows `/data/Large Objects` with Change and "Next to the archive file", and the hint "A folder for this archive will be created there. The archive stores its exact path. If you move or rename the folder, the archive no longer finds the large objects."
- **AND** the folder's contents are unchanged

#### Scenario: Back to the folder next to the archive file
- **GIVEN** `/data/Large Objects` is chosen
- **WHEN** the user activates "Next to the archive file"
- **THEN** the checkbox stays checked and the page shows "The folder will be created next to the archive file." and no longer the path

#### Scenario: Cancelled folder choice
- **GIVEN** the checked checkbox without a chosen folder
- **WHEN** the user activates "Choose another folder" and cancels the file chooser
- **THEN** the checkbox stays checked and the page still says that the folder will be created next to the archive file
- **GIVEN** `/data/Large Objects` is chosen
- **WHEN** the user activates Change and cancels the file chooser
- **THEN** the page still shows `/data/Large Objects`

#### Scenario: Unchecking forgets the chosen folder
- **GIVEN** the metadata page with a chosen folder
- **WHEN** the user unchecks the checkbox
- **THEN** the page shows neither the path nor a button for the folder, but the help text
- **AND** whether "Archive database" and "Save metadata only" are enabled has not changed
- **WHEN** the user checks the checkbox again
- **THEN** the page says that the folder will be created next to the archive file

#### Scenario: Folder chooser without a session
- **GIVEN** the metadata page and an agent that answers the file requests with 401
- **WHEN** the user checks the checkbox and activates "Choose another folder"
- **THEN** the file chooser shows the localized missing-session message and lists no folder
