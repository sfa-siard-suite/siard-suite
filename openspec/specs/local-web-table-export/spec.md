# local-web-table-export Specification

## Purpose

Lets the user of the local web app export selected tables of an open archive as HTML to a folder on their computer, follow the export's progress, cancel it and open the result in the system file browser.

## Requirements

### Requirement: Export button on the archive page

The archive page `/archives/{archiveId}` SHALL show an outlined Export button in its bottom button row, next to Close. It SHALL open the export dialog. While the archive has unsaved metadata changes, it SHALL be disabled and hovering or keyboard-focusing it SHALL show the tooltip "Save or discard your changes before exporting." in the interface language.

#### Scenario: Open the dialog
- **GIVEN** `sample.siard` open on the archive page with no unsaved changes
- **WHEN** the user activates Export
- **THEN** the export dialog opens and no export request has been sent

#### Scenario: Unsaved changes
- **GIVEN** the archive page with one changed metadata field
- **WHEN** the user hovers or keyboard-focuses Export
- **THEN** Export is disabled and the tooltip "Save or discard your changes before exporting." is shown in the interface language
- **AND** activating it opens no dialog

#### Scenario: Without a session
- **GIVEN** the archive page whose API requests are answered 401
- **WHEN** the page loads
- **THEN** it shows the session warning and no archive data, and no Export dialog can be opened
- **AND** no launch token appears in the address bar or in any request

### Requirement: Export dialog choices

The export dialog SHALL show the archive's schemas with their tables as a tree with checkboxes (tables only, no views), all unchecked and expanded, and a target folder chosen with the folder chooser. Checking a schema SHALL check all its tables. Start SHALL be enabled only with at least one table checked and a folder chosen; Cancel SHALL close the dialog without a request.

#### Scenario: Choose tables and folder
- **GIVEN** the export dialog for `sample.siard`
- **WHEN** the user checks `TSIMPLE` and chooses a folder with "Choose folder…"
- **THEN** the dialog shows the chosen folder's absolute path and Start is enabled

#### Scenario: Nothing chosen
- **GIVEN** the export dialog with no table checked or no folder chosen
- **WHEN** the user looks at Start
- **THEN** Start is disabled
- **WHEN** the user activates Cancel
- **THEN** the dialog closes and no export request was sent

#### Scenario: Another tab closed the archive
- **GIVEN** the export dialog open and the same archive closed from another tab
- **WHEN** the user activates Start
- **THEN** the request is answered 404 and the dialog says that the archive is no longer open, with OK returning to `/`

#### Scenario: Window regains focus
- **GIVEN** the export dialog with `TSIMPLE` checked and a folder chosen
- **WHEN** the window loses and regains focus and the page reloads its data
- **THEN** the dialog stays open with the same checked tables and folder

#### Scenario: Without a session
- **GIVEN** the export dialog whose session has become invalid
- **WHEN** the user activates Start and the request is answered 401
- **THEN** the dialog closes, the page shows the session warning, and no launch token appears in the address bar or in any request

### Requirement: Starting an export

`POST /api/archive-files/{archiveId}/exports` with `{"format": "html", "folder": <absolute path>, "tables": [{"schema", "table"}, ...]}` SHALL start the export as a job and answer 202 with its `exportId`. It SHALL answer 400 for another format, an empty or unknown table list or a relative folder; 404 for an unknown archive; 409 with the problem type `urn:siard-suite:export-target-exists` naming the path when a file exists; 409 `urn:siard-suite:export-running` when an export of the archive runs.

#### Scenario: Start
- **GIVEN** `sample.siard` open and an empty, writable folder
- **WHEN** an export of `SampleSchema.TSIMPLE` to it is posted
- **THEN** the answer is 202 with an `exportId`

#### Scenario: Invalid request
- **WHEN** an export is posted with the format `csv`, with no tables, with the table `SampleSchema.NOPE`, or with the folder `relative/path`
- **THEN** each answer is 400 and no file is written

#### Scenario: File already exists
- **GIVEN** the folder already contains `SampleSchema/TSIMPLE.html`
- **WHEN** the export of `SampleSchema.TSIMPLE` to it is posted
- **THEN** the answer is 409 with the problem type `urn:siard-suite:export-target-exists`, naming that file, and the file is unchanged
- **AND** the dialog shows that message and stays open so another folder can be chosen

#### Scenario: Second export of the same archive
- **GIVEN** an export of the archive is running
- **WHEN** another export of it is posted
- **THEN** the answer is 409 with the problem type `urn:siard-suite:export-running`

#### Scenario: Without a session
- **WHEN** an export is posted without a valid session
- **THEN** the answer is 401 and no file is written

### Requirement: Waiting for the start of an export

From Start until its request is answered, which takes up to the lock timeout while the archive is busy, Start, Cancel and "Choose folder…" SHALL be disabled and the dialog SHALL not be closable. After a refused start they SHALL be enabled again.

#### Scenario: Start is waiting for its answer
- **GIVEN** the export dialog whose Start was activated and whose request is not answered yet
- **WHEN** the user activates Start again or presses Escape
- **THEN** Start, Cancel and "Choose folder…" are disabled, the dialog stays open and only one export request was sent
- **WHEN** the request is answered 202
- **THEN** the dialog shows the export's progress

#### Scenario: The start is refused
- **GIVEN** the export dialog whose Start was activated
- **WHEN** the request is answered 409 with the problem type `urn:siard-suite:export-target-exists`
- **THEN** the dialog shows the message, and Start, Cancel and "Choose folder…" are enabled

#### Scenario: Without a session
- **GIVEN** the export dialog whose Start was activated
- **WHEN** the request is answered 401
- **THEN** the dialog closes, the page shows the session warning, and no launch token appears in the address bar or in any request

### Requirement: Export progress

`GET /api/archive-files/{archiveId}/exports/{exportId}/events` SHALL be an event stream that sends the export's current state on subscribe, then each change, and ends after a final state. A state is `running` with `percent` (rows done of all selected tables' rows), `table`, `tablesDone` and `tablesTotal`; or the final `done` with `folder`, `failed` with `message`, or `cancelled`. A finished export's final state SHALL stay readable until the archive is closed.

#### Scenario: Progress rises to done
- **GIVEN** a started export of `SampleSchema.TSIMPLE`
- **WHEN** its events are read until the stream ends
- **THEN** the `percent` values never decrease, and the last event is `done` with the target folder

#### Scenario: Failed export
- **GIVEN** an export that fails on a LOB path leaving its folder
- **WHEN** its events are read
- **THEN** the last event is `failed` with a `message` naming the LOB path, and the export's files are deleted

#### Scenario: Subscribing after the end
- **GIVEN** a finished export
- **WHEN** its events are subscribed again
- **THEN** the stream sends the final state once and ends

#### Scenario: Unknown export or no session
- **WHEN** the events of an unknown `exportId` are requested, or of a known one without a valid session
- **THEN** the answers are 404 and 401, the latter without any state

### Requirement: Cancelling an export

`DELETE /api/archive-files/{archiveId}/exports/{exportId}` SHALL cancel a running export and answer 204; the export's state becomes `cancelled` once it has deleted every file and folder it created. Cancelling a finished export SHALL answer 204 and change nothing.

#### Scenario: Cancel while running
- **GIVEN** a running export into a folder that also contains `notes.txt`
- **WHEN** the export is cancelled
- **THEN** the answer is 204, the state becomes `cancelled` and the folder contains only `notes.txt`

#### Scenario: Cancel after done
- **GIVEN** a finished export
- **WHEN** it is cancelled
- **THEN** the answer is 204, the state stays `done` and its files stay

#### Scenario: Cancel without a session
- **WHEN** a running export is cancelled without a valid session
- **THEN** the answer is 401 and the export keeps running

### Requirement: Progress dialog and result

After Start, the dialog SHALL show the export's progress (current table, "n of m tables", a bar with the percent) and Cancel, and SHALL not be closable otherwise. When done, it SHALL say so and offer "Show in file browser", which opens the target folder in the system file manager, and Close. When failed, it SHALL show the message and OK.

#### Scenario: Successful export
- **GIVEN** an export of `SampleSchema.TSIMPLE` started from the dialog
- **WHEN** it finishes
- **THEN** the dialog says that the export is done and shows "Show in file browser" and Close
- **WHEN** the user activates "Show in file browser"
- **THEN** `POST /api/files/reveal` is sent with the target folder

#### Scenario: Cancel from the dialog
- **GIVEN** the progress dialog of a running export
- **WHEN** the user activates Cancel
- **THEN** the cancel request is sent, the dialog closes once the state is `cancelled`, and the archive page is shown as before
- **AND** Escape and clicks outside the dialog do not close it while the export runs

#### Scenario: Session lost while running
- **GIVEN** the progress dialog of a running export
- **WHEN** the event stream ends without a final state and subscribing again is answered 401
- **THEN** the dialog closes, the page shows the session warning and no launch token appears in the address bar or in any request

### Requirement: Leaving the page during an export

While an export is starting or running, the page SHALL ask before it is left: a navigation inside the app that leaves the archive, including the browser's back and forward, SHALL open a dialog saying that the export continues but can no longer be followed or cancelled, with Stay and Leave; a reload or closing the tab SHALL make the browser ask. Leaving SHALL NOT cancel the export. Once the export has ended, the page SHALL no longer ask.

#### Scenario: Stay or leave
- **GIVEN** the progress dialog of a running export, opened after the start page
- **WHEN** the user goes back in the browser
- **THEN** the dialog "Export is running" is shown and the address is still the archive page's
- **WHEN** the user activates Stay
- **THEN** that dialog closes and the export's progress is shown
- **WHEN** the user goes back again and activates Leave
- **THEN** the start page is shown

#### Scenario: Reload or close the tab
- **GIVEN** the progress dialog of a running export
- **WHEN** the page receives `beforeunload`
- **THEN** the page cancels the event, so the browser asks

#### Scenario: Export ends while the dialog is open
- **GIVEN** the dialog "Export is running" open during an export
- **WHEN** the export finishes
- **THEN** that dialog closes, the archive page stays and the export dialog says that the export is done
- **WHEN** the user goes back in the browser
- **THEN** the start page is shown without asking

#### Scenario: Session lost while running
- **GIVEN** the progress dialog of a running export
- **WHEN** the event stream ends without a final state and subscribing again is answered 401
- **THEN** the page shows the session warning, no longer cancels `beforeunload`, and no launch token appears in the address bar or in any request

### Requirement: Export ends with the app's windows

When the agent shuts down, because its last window was closed or otherwise, it SHALL cancel each running export and wait until its files are deleted before closing the archives.

#### Scenario: Last window closed during an export
- **GIVEN** a running export into a folder that also contains `notes.txt`
- **WHEN** the last browser window of the app is closed and the agent exits
- **THEN** the folder contains only `notes.txt`

#### Scenario: Archive close waits for the export
- **GIVEN** a running export of an archive
- **WHEN** another tab closes the archive
- **THEN** the close request is answered only after the export ended, or 503 after the lock timeout while it still runs, and the export's files are complete or deleted, never partly written

#### Scenario: No session cannot end an export
- **WHEN** a request without a valid session tries to close the archive of a running export
- **THEN** the answer is 401 and the export keeps running
