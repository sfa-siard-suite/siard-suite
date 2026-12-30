# local-web-archive-metadata-step Specification

## Purpose

Lets the user of the local web app describe the database, set the archiving options and choose the target file before the database is archived, as the desktop app's metadata page does.

## Requirements

### Requirement: Metadata page fields

The route `/archive/metadata/{previewId}` SHALL show, for a ready preview, the groups "About the database" (database name, description, data owner, time of origin), "Contact for questions" (name, contact details) and "Archiving options" (folder for large objects, "Archive views as tables"), localized in de, fr, it and en. The database name SHALL be read-only. The metadata fields SHALL start with the preview archive's values, and the placeholder `(...)` SHALL be shown as empty.

#### Scenario: Fields of a new preview
- **GIVEN** a ready preview of the database `customers_db` whose archive holds `(...)` as data owner and time of origin
- **WHEN** the metadata page is shown
- **THEN** the database name shows `customers_db` and cannot be edited
- **AND** data owner and time of origin are empty, neither "Store large objects in a separate folder" nor "Archive views as tables" is checked

#### Scenario: Entered values are not overwritten by a reload
- **GIVEN** the metadata page with `City archive` entered as data owner
- **WHEN** the window regains focus and the archive is requested again
- **THEN** the data owner still shows `City archive`

#### Scenario: Narrow metadata page
- **GIVEN** a 360 by 800 CSS-pixel viewport
- **WHEN** the metadata page is shown
- **THEN** the fields are stacked in one column and the page scroll width is no greater than the viewport width

#### Scenario: Metadata page without a session
- **GIVEN** the agent answers the page's requests with 401
- **WHEN** the metadata page is shown
- **THEN** the localized missing-session message is shown and no field and no metadata value is displayed
- **AND** no launch token appears in the address bar or in any request

#### Scenario: Archive cannot be loaded
- **GIVEN** a ready preview whose archive request is answered 500
- **WHEN** the metadata page is shown
- **THEN** it says that the database structure could not be loaded, and shows no field and neither "Archive database" nor "Save metadata only"
- **AND** if only a later request, such as the one on window focus, is answered 500, the form and the entered values stay

### Requirement: Read-only and editable fields look different

As in metadata editing, a read-only field SHALL have the light background `#f5f7fa` and a field the user can change a white one, both with the field border. The database name SHALL be the only read-only field.

#### Scenario: Field backgrounds
- **GIVEN** a ready preview
- **WHEN** its metadata page is shown
- **THEN** the database name has the background `#f5f7fa`
- **AND** the description, data owner, time of origin, name and contact details have a white background

#### Scenario: Mandatory field in error keeps its background
- **GIVEN** the metadata page
- **WHEN** the user leaves the data owner empty and it shows "Mandatory field"
- **THEN** the data owner still has a white background

#### Scenario: No fields without a session
- **GIVEN** the agent answers the page's requests with 401
- **WHEN** the metadata page is shown
- **THEN** the localized missing-session message is shown and neither a read-only nor an editable field is displayed

### Requirement: Mandatory fields

Data owner and time of origin SHALL be marked as mandatory; a value of only spaces SHALL count as empty. While either is empty, "Archive database" and "Save metadata only" SHALL be disabled, and hovering or keyboard-focusing either SHALL show the tooltip "Fill in all mandatory fields." in the interface language. A mandatory field that the user leaves empty SHALL show "Mandatory field".

#### Scenario: Page opens without errors
- **GIVEN** a ready preview without a data owner and time of origin
- **WHEN** the metadata page is shown
- **THEN** no field shows "Mandatory field"
- **AND** "Archive database" and "Save metadata only" are disabled, and keyboard-focusing either shows the tooltip "Fill in all mandatory fields."

#### Scenario: Mandatory field left empty
- **GIVEN** the metadata page with an empty data owner
- **WHEN** the user focuses the data owner, enters only spaces and moves to the next field
- **THEN** the data owner shows "Mandatory field"
- **AND** activating "Archive database" or "Save metadata only" opens no file chooser

#### Scenario: All mandatory fields filled
- **GIVEN** the metadata page
- **WHEN** the user enters `City archive` as data owner and `1998-2020` as time of origin
- **THEN** "Archive database" and "Save metadata only" are enabled and show no tooltip

#### Scenario: Entered values are not sent
- **GIVEN** a network-request recorder and the metadata page
- **WHEN** the user fills in every field and moves to the preview and back
- **THEN** no request other than `GET` is sent, and no request contains an entered value

### Requirement: Archiving options name their action

The group "Archiving options" SHALL always show a line right below its title, in the interface language, saying that its options only apply to "Archive database", not to "Save metadata only".

#### Scenario: Line shown
- **GIVEN** a ready preview
- **WHEN** its metadata page is shown, with "Archive views as tables" checked and not checked
- **THEN** the group shows, right below its title, the line "These options only apply to Archive database, not to Save metadata only."

#### Scenario: Line follows the interface language
- **GIVEN** the metadata page in each of de, fr, it and en
- **WHEN** the line is shown
- **THEN** it names both actions with the same words as their buttons, and no raw translation key is displayed

#### Scenario: No options without a session
- **GIVEN** the agent answers the page's requests with 401
- **WHEN** the metadata page is shown
- **THEN** the localized missing-session message is shown, and neither the options nor the line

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

### Requirement: Preview lifetime on the metadata page

Opening the metadata page SHALL keep the preview, its archive and its database connection open. The archive idle timeout SHALL apply as on the preview page: without a request for that time, the preview's archive and database connection are closed. The page SHALL NOT send requests only to keep them open. Confirmed Cancel SHALL send `DELETE` for the preview and navigate to `/`.

#### Scenario: Connection open on the metadata page
- **GIVEN** a ready preview with archive id `A`
- **WHEN** the user activates Next and the metadata page is shown
- **THEN** `GET /api/archives/A` answers 200 and the preview's database connection is open

#### Scenario: Closed after the idle timeout
- **GIVEN** the metadata page with `City archive` entered as data owner and an archive idle timeout of 30 minutes
- **WHEN** 31 minutes pass without a request and the window then regains focus
- **THEN** no request was sent during the 31 minutes, and the archive request is answered 404
- **AND** the page lists the data owner with `City archive` for copying

#### Scenario: Cancel closes the preview
- **GIVEN** the metadata page
- **WHEN** the user activates Cancel and confirms
- **THEN** a `DELETE /api/database-previews/{previewId}` request is sent and the route becomes `/`

#### Scenario: Session lost while filling in the form
- **GIVEN** the metadata page with entered values
- **WHEN** the next request of the archive is answered 401
- **THEN** the localized missing-session message is shown and no entered value is displayed

### Requirement: The metadata page lists the entered values if the preview was closed

When the preview or its archive is answered 404 on the metadata page, the page SHALL show instead of the form a localized message that the connection to the database was closed, and every value the user entered or changed (field and value), selectable for copying. It SHALL send no further archive request and SHALL show neither "Archive database" nor "Save metadata only". Back SHALL open the connection details with the values entered there before and an empty password.

#### Scenario: Preview closed by another window
- **GIVEN** the metadata page with `City archive` entered as data owner and `/data/Large Objects` chosen as folder, and a second window that starts a new preview
- **WHEN** the first window regains focus and its archive request is answered 404
- **THEN** the page says that the connection to the database was closed and lists the data owner with `City archive` and the folder with `/data/Large Objects`, and no field left unchanged
- **AND** "Archive database" and "Save metadata only" are not shown and no further archive request follows

#### Scenario: Folder next to the archive file is listed
- **GIVEN** the metadata page on which the user has only checked "Store large objects in a separate folder"
- **WHEN** its archive request is answered 404
- **THEN** the page lists the folder for large objects with "Next to the archive file"

#### Scenario: Nothing entered
- **GIVEN** the metadata page on which the user has changed nothing
- **WHEN** its archive request is answered 404
- **THEN** the page says that the connection to the database was closed and lists no values

#### Scenario: Back from a closed preview
- **GIVEN** the metadata page that lists the entered values because the preview was closed
- **WHEN** the user activates Back
- **THEN** the connection details show the host, port, database name and user entered before and an empty password

#### Scenario: Closed preview without a session
- **GIVEN** the metadata page with entered values, whose preview was closed by another window
- **WHEN** its next archive request is answered 401
- **THEN** only the localized missing-session message is shown and no entered value is listed

### Requirement: Entered values survive going back to the preview

While the preview is open, Back SHALL return to it without closing it. When the user opens the metadata page of the same preview again, by Next or the browser's forward button, every entered value and option SHALL be as before. Entered values SHALL NOT be written to browser storage and SHALL NOT be used for another preview.

#### Scenario: Back and forward again
- **GIVEN** the metadata page with a data owner, a folder for large objects and "Archive views as tables" checked
- **WHEN** the user activates Back and then Next
- **THEN** the three values are shown as before
- **AND** no `DELETE` request was sent

#### Scenario: Browser back and forward
- **GIVEN** the metadata page with `City archive` entered as data owner
- **WHEN** the user goes back and forward with the browser's buttons
- **THEN** the data owner shows `City archive`

#### Scenario: A new preview starts fresh
- **GIVEN** the metadata page of a preview with `City archive` entered as data owner
- **WHEN** the user goes back to the connection details, connects again and opens the new preview's metadata page
- **THEN** the data owner is empty

#### Scenario: Nothing in browser storage
- **GIVEN** the metadata page with every field filled
- **WHEN** local storage and session storage are read
- **THEN** neither contains an entered value
