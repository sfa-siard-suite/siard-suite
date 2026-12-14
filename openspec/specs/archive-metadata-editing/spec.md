# archive-metadata-editing Specification

## Purpose

Lets a user correct the descriptive metadata of an open SIARD archive in the shared archive views and
save it back to the archive file, without silently overwriting the file, upgrading its SIARD version or
losing edits made at the same time elsewhere.

## Requirements

### Requirement: Editability of an archive is reported

`GET /api/archives/{archiveId}` SHALL also return `formatEditable` (false for a SIARD 1.0 archive), `fileWritable` (whether the agent may write the archive file), `revision`, an opaque value that changes whenever the archive file changes, and `fileName`, the archive file's name without its folder.

#### Scenario: Editable SIARD 2.2 archive
- **GIVEN** a valid session and a writable copy of `sample.siard` (SIARD 2.2) opened in the caller's scope
- **WHEN** `GET /api/archives/{archiveId}` is requested twice
- **THEN** both responses are 200 with `formatEditable` true, `fileWritable` true, `fileName` `sample.siard` and the same non-empty `revision`

#### Scenario: SIARD 1.0 archive and read-only file
- **GIVEN** a copy of `sql1999.siard` (SIARD 1.0) opened, and a copy of `sample.siard` whose file the agent may not write, opened
- **WHEN** `GET /api/archives/{archiveId}` is requested for each
- **THEN** the first answers 200 with `formatEditable` false and the second 200 with `formatEditable` true and `fileWritable` false

#### Scenario: Request without a session
- **GIVEN** an opened archive
- **WHEN** `GET /api/archives/{archiveId}` is requested without a valid session
- **THEN** the response status is 401 and the body contains no `revision`

### Requirement: Editable metadata fields

The fields the desktop app edits and can save SHALL be editable: the database's name, description, data owner, data origin timespan, archiver and archiver contact; the description of every schema, table, view, column, type, attribute, routine and parameter; a view's query; a routine's body; a column's MIME type. All other fields SHALL stay read-only, including a view's original query and a routine's source, which siard-api refuses to change in an existing archive.

#### Scenario: Editable and read-only fields of a table page
- **GIVEN** the local app shows the table `TSIMPLE` of an editable `sample.siard` at `/archives/{archiveId}/schemas/0/tables/0`
- **WHEN** the page is shown
- **THEN** the description is an enabled text input
- **AND** the number of records is shown without an input, and the columns grid has no editable cell

#### Scenario: Archival date and other fixed fields
- **GIVEN** the local app shows the database metadata of an editable `sample.siard`
- **WHEN** the page is shown
- **THEN** exactly the fields database name, description, data owner, data origin timespan, archiver and archiver contact are text inputs
- **AND** the archival date, the SIARD version, the database product, the connection, the database user and the LOB folder are shown without an input

#### Scenario: Editing needs a session
- **GIVEN** the local app shows an editable archive and the session is lost
- **WHEN** the next archive request is answered 401
- **THEN** the page shows the session warning and no text input, no action bar and no metadata value

### Requirement: Editing is enabled by the host app

The shared views SHALL show text inputs only when the host app enables editing and the archive is `formatEditable`. The local app SHALL enable it. For a SIARD 1.0 archive the views SHALL show all fields read-only and a note that SIARD 1.0 archives cannot be edited.

#### Scenario: Local app enables editing
- **GIVEN** the local app and an opened, editable `sample.siard`
- **WHEN** the database metadata is shown
- **THEN** the database name is a text input holding `Sample Database`

#### Scenario: SIARD 1.0 archive is read-only
- **GIVEN** the local app and an opened copy of `sql1999.siard`
- **WHEN** the database metadata is shown
- **THEN** the page contains no text input and shows the note that SIARD 1.0 archives cannot be edited
- **AND** `POST /api/archives/{archiveId}/metadata` with any change is answered 422 and the file's bytes are unchanged

#### Scenario: Mount without editing
- **GIVEN** an app mounts the shared views without enabling editing, for an editable archive
- **WHEN** any page is shown
- **THEN** the page contains no text input, no action bar and no SIARD 1.0 note

#### Scenario: Editing without a session
- **GIVEN** the local app and a window whose session is no longer valid
- **WHEN** the user visits `/archives/{archiveId}` of an editable archive
- **THEN** the archive request is answered 401, the page shows the session warning and no text input, and no launch token appears in the address bar or in any request

### Requirement: Look of editable, read-only and changed fields

Like the desktop app, a read-only field SHALL have the light background `#f5f7fa` and an editable field a white one, both with the field border. A changed field SHALL additionally have a 2 px accent border and a dot next to its label with the accessible name "changed" in the interface language. A mandatory field's label SHALL end with `*`.

#### Scenario: Changed field is marked
- **GIVEN** the database metadata of an editable `sample.siard` in the local app
- **WHEN** the user changes the description
- **THEN** the description input has a 2 px border in the accent colour and its label is followed by an element with the accessible name "changed"
- **AND** the archival date's value has the background `#f5f7fa` and the database name input a white background

#### Scenario: Value changed back
- **GIVEN** the user changed the description
- **WHEN** the user restores the description's original text
- **THEN** the field has no accent border and no "changed" dot

#### Scenario: Mandatory labels
- **GIVEN** the database metadata of an editable archive
- **WHEN** the page is shown in English
- **THEN** the labels of database name, data owner and data origin timespan end with `*`, and no other label does

#### Scenario: No field styles without a session
- **GIVEN** the local app shows the database metadata of an editable archive and the session is lost
- **WHEN** the metadata request is answered 401
- **THEN** the page shows the session warning and no field, no "changed" dot and no launch token in the address bar

### Requirement: One draft per open archive

Edits SHALL be kept in the browser as one draft per open archive until saved or discarded. Moving between the pages of the archive SHALL keep the draft without asking. The structure tree SHALL mark each page with a changed field, and each of its parent entries, with the "changed" dot.

#### Scenario: Draft survives page changes
- **GIVEN** the user changed the description of table `TSIMPLE`
- **WHEN** the user opens the database metadata in the tree and then `TSIMPLE` again
- **THEN** no dialog is shown and the description still holds the changed text
- **AND** the tree entries `TSIMPLE`, its group "Tables (n)", its schema and `Sample Database` show the "changed" dot

#### Scenario: Mandatory field left empty
- **GIVEN** the database metadata of an editable archive
- **WHEN** the user empties the database name
- **THEN** the field shows "Mandatory field" in the interface language
- **AND** Save and Save as are disabled until the field is no longer empty, and hovering or keyboard-focusing either shows the tooltip "Fill in all mandatory fields." in the interface language

#### Scenario: Draft keeps the archive open
- **GIVEN** an archive with the registry's 30 minute idle timeout and a draft with one change
- **WHEN** 31 minutes pass without user action
- **THEN** the archive is still registered and a save request is answered 200, not 404

#### Scenario: Draft is not sent without saving
- **GIVEN** a network-request recorder and an editable archive
- **WHEN** the user changes three fields and moves between pages
- **THEN** no request other than `GET` is sent

#### Scenario: Draft after the session is lost
- **GIVEN** the local app and an archive page with a changed field
- **WHEN** the next request of the archive is answered 401
- **THEN** the page shows the session warning and neither the fields nor the changed text, and no launch token appears in the address bar or in any request

### Requirement: Action bar for unsaved changes

While the draft has changes, the archive page's bottom button row SHALL show, right-aligned after the host app's own actions such as Close, the number of changed fields and the actions Discard, Save as and Save, with Save last as the main action. Discard SHALL restore every field's saved value and hide them.

#### Scenario: Bar appears and Discard restores
- **GIVEN** an editable archive without changes, showing no action bar
- **WHEN** the user changes two fields and activates Discard
- **THEN** while changed, the bottom button row shows Close on the left and, right-aligned, "2" changed fields, Discard, Save as and Save, with Save as the filled main button
- **AND** after Discard both fields hold their saved values, no "changed" dot is shown and the bar is hidden

#### Scenario: Host app without Save as
- **GIVEN** an app enables editing but provides no Save as target
- **WHEN** the user changes a field
- **THEN** the bar shows Discard and Save only

#### Scenario: Bar without a session
- **GIVEN** the action bar is shown for two changed fields
- **WHEN** a later archive request is answered 401
- **THEN** the page shows the session warning, the action bar is hidden and no save request is sent

### Requirement: Save writes the changes into the archive file

`POST /api/archives/{archiveId}/metadata` with `{"revision", "changes": [{"path", "field", "value"}]}` SHALL write the changes into the archive file and answer 200 with the new `revision`. `path` names the object by the archive API's path (empty for the database). An unknown object, a field that is not editable or an empty mandatory field SHALL be answered 422 and change nothing.

#### Scenario: Save a column description
- **GIVEN** a valid session and a writable copy of `sample.siard` opened, with its `revision`
- **WHEN** the client posts that revision and the change `{"path": "/schemas/0/tables/0/columns/0", "field": "description", "value": "Primary key"}`
- **THEN** the response is 200 with a `revision` different from the old one
- **AND** after closing and reopening the file, the column's description is `Primary key` and every other field is unchanged

#### Scenario: Invalid change
- **GIVEN** an opened, writable copy of `sample.siard`
- **WHEN** the client posts a change of `archivalDate`, a change for `/schemas/9`, or `dbName` with value `" "`
- **THEN** each response is 422 with problem details and the file's bytes are unchanged

#### Scenario: File cannot be reopened after a failed write
- **GIVEN** an opened, writable copy of `sample.siard` whose write fails halfway and whose file then cannot be reopened
- **WHEN** a valid save request is sent
- **THEN** the response is 500 with the problem type `urn:siard-suite:archive-not-reopened`
- **AND** the archive is closed: `GET /api/archives/{archiveId}` answers 404

#### Scenario: Save without a session
- **GIVEN** an opened, writable copy of `sample.siard`
- **WHEN** a valid save request is sent without a valid session
- **THEN** the response status is 401 and the file's bytes are unchanged

### Requirement: Save errors name their cause

A failed Save or Save as SHALL carry a `cause` in its problem details: `read-only` (422), or `in-use`, `disk-full`, `missing` or `other` (500, with the system's error text in `detail`). The error dialog SHALL show the cause in the interface language: the file is read-only, open in another program, there is not enough disk space, the file was moved or deleted, or, for `other`, a general message with the system's error text.

#### Scenario: Cause shown in the error dialog
- **GIVEN** an edited archive and save requests answered with each of the five causes
- **WHEN** the user confirms Overwrite
- **THEN** the error dialog shows the message for that cause in the interface language, for `other` also the system's error text
- **AND** after OK the page shows the archive with the draft unchanged

#### Scenario: Missing file and read-only file at save time
- **GIVEN** an opened, writable copy of `sample.siard` that is deleted, and in another run made read-only, after it was loaded
- **WHEN** a valid save request is sent
- **THEN** the first is answered 500 with `cause` `missing` and the second 422 with `cause` `read-only`, and no file is created or changed
- **AND** when the reopen after a failed write also fails, the problem type is `urn:siard-suite:archive-not-reopened` and the error dialog shows both the damage warning and the cause

#### Scenario: Errors need a session
- **GIVEN** an archive whose file was deleted after it was loaded
- **WHEN** a save request is sent without a valid session
- **THEN** the response is 401 with no `cause` and no system error text

### Requirement: Save asks before overwriting

Save SHALL first ask whether to overwrite the archive file, naming it, with Cancel, Save as and Overwrite. For a SIARD 2.1 archive the question SHALL also say that the file becomes SIARD 2.2, that this cannot be undone, and suggest Save as when in doubt. Only Overwrite SHALL send the save request.

#### Scenario: Overwrite confirmed
- **GIVEN** an edited, writable copy of `sample.siard` named `sample.siard`
- **WHEN** the user activates Save
- **THEN** a dialog asks whether to overwrite `sample.siard` and no save request has been sent
- **AND** after Overwrite the save request is sent once, the bar is hidden and the field shows the saved value without a "changed" dot

#### Scenario: SIARD 2.1 upgrade warning, and cancel
- **GIVEN** an edited copy of `sql2008_2_1.siard`
- **WHEN** the user activates Save and then Cancel
- **THEN** the dialog said that the file becomes SIARD 2.2 and suggested Save as
- **AND** after Cancel no save request was sent, the draft is unchanged and the file's bytes are unchanged

#### Scenario: Saved SIARD 2.1 archive is a valid 2.2 archive
- **GIVEN** an opened, writable copy of `sql2008_2_1.siard`
- **WHEN** a description change is saved
- **THEN** the reopened file reports `version` `2.2`, holds the new description, and every table's rows equal those before saving
- **AND** its header holds the 2.2 `metadata.xsd` and `table.xsd`, the same as `create()` writes, and no `siardversion/2.1/` folder

#### Scenario: File the agent may not write
- **GIVEN** an edited archive with `fileWritable` false
- **WHEN** the action bar is shown
- **THEN** Save is disabled and Save as is enabled
- **AND** hovering or keyboard-focusing Save shows the tooltip "The file cannot be written. Use Save as." in the interface language, and activating it sends no request
- **AND** a save request for this archive is answered 422 and the file's bytes are unchanged

#### Scenario: Overwrite after the session is lost
- **GIVEN** the overwrite dialog is shown and the session has been lost meanwhile
- **WHEN** the user activates Overwrite
- **THEN** the save request is answered 401, the page shows the session warning and the file's bytes are unchanged

### Requirement: Saving is shown until it ends

While a Save or Save as request runs, the views SHALL show a "Saving…" dialog with a progress indicator that cannot be closed and has no cancel action, and SHALL accept no further edit or save action. On success the dialog SHALL close; on an error other than 401 and a 409 with the problem type `urn:siard-suite:archive-changed` it SHALL turn into an error dialog with the error's message and OK, which closes it.

#### Scenario: Long Save as
- **GIVEN** an edited archive and a save-as request that takes 5 seconds to answer 201
- **WHEN** the user confirms the target
- **THEN** during those 5 seconds the "Saving…" dialog is shown, Escape does not close it and the fields and buttons behind it cannot be used
- **AND** the dialog says in the interface language that Save as copies the whole archive, can take several minutes and that the window should stay open; for Save it does not
- **AND** after the answer the dialog is closed and the new archive is shown

#### Scenario: Save fails while saving
- **GIVEN** an edited archive and a save request answered 500 after 2 seconds
- **WHEN** the user confirms Overwrite
- **THEN** the "Saving…" dialog is shown until the answer, then turns into an error dialog saying the archive could not be saved
- **AND** after OK the dialog is closed and the draft is unchanged

#### Scenario: Session lost while saving
- **GIVEN** an edited archive and a save request answered 401
- **WHEN** the user confirms Overwrite
- **THEN** the "Saving…" dialog closes, the page shows the session warning and no field value is shown

### Requirement: A lost archive keeps the unsaved changes readable

When a save ends with `urn:siard-suite:archive-not-reopened` or 404, or another archive request with 404 while the draft has changes, the views SHALL show instead of the archive a message for the case and all unsaved changes (location, field, text), selectable for copying; after a save, once the error dialog is closed. They SHALL send no further archive request; the bottom row SHALL show only Close, without the leave dialog.

#### Scenario: File may be damaged
- **GIVEN** a draft with changes on two pages, the database description and table `TSIMPLE`'s description, and a Save answered 500 with `urn:siard-suite:archive-not-reopened`
- **WHEN** the user closes the error dialog with OK
- **THEN** the page says that saving failed, the file may be damaged, and the changes can be entered again in a backup or copy of the archive
- **AND** it lists `Sample Database > Description` and `SampleSchema > TSIMPLE > Description` with their texts, no archive request follows, and Close leaves without a dialog

#### Scenario: Archive no longer open
- **GIVEN** a draft with one change and a Save, or in another run a Save as, answered 404
- **WHEN** the user closes the error dialog with OK
- **THEN** the page says the archive is no longer open and the changes can be entered again after opening it, and lists the change with its text

#### Scenario: Archive closed elsewhere while the draft has changes
- **GIVEN** the local app shows an archive with a changed database description, and another tab closes the same archive
- **WHEN** the window gets the focus again and the archive request is answered 404
- **THEN** the page says that the archive is no longer open and lists `Sample Database > Description` with its text, instead of only the message
- **AND** no further archive request follows and Close leaves without the leave dialog

#### Scenario: Lost archive and lost session
- **GIVEN** the local app shows the list of unsaved changes of a lost archive and the session is no longer valid
- **WHEN** the window gets the focus again, and then the user activates Close
- **THEN** no request is sent on the focus and the list stays visible, since it lives in the browser and needs no session
- **AND** on Close, `DELETE /api/archives/{archiveId}` is answered 401, the route becomes `/` without the leave dialog, and no launch token appears in the address bar or in any request

### Requirement: Save refuses a changed file

The save request SHALL be answered 409 with the problem type `urn:siard-suite:archive-changed` and change nothing when the archive file changed since `revision`. The app SHALL then keep the draft and offer Cancel, Discard and reload, and Save as (when the host app provides it), explaining that Save as applies the changes to the current content of the file.

#### Scenario: File changed by another tab
- **GIVEN** two tabs with the same file open, and tab A saved a change of the database description
- **WHEN** tab B saves its change of a table description with its old `revision`
- **THEN** the response is 409 with the problem type `urn:siard-suite:archive-changed` and the file holds A's change only
- **AND** tab B shows the conflict dialog and its changed field still holds B's text

#### Scenario: Discard and reload
- **GIVEN** the conflict dialog is shown in tab B
- **WHEN** the user activates Discard and reload
- **THEN** the draft is empty, the bar is hidden and the pages show the file's current values, including A's change

#### Scenario: Conflict check needs a session
- **GIVEN** an archive whose file changed since its `revision`
- **WHEN** the save request is sent without a valid session
- **THEN** the response status is 401, not 409, and the file's bytes are unchanged
