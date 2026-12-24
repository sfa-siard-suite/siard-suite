# Spec Delta

## Purpose

Lets the user of the local web app write a database, or only its metadata, to a SIARD file, follow and cancel the run from anywhere in the app, and see whether the archive is complete and where it is.

## ADDED Requirements

### Requirement: Start an archive run

`POST /api/archive-runs` SHALL accept the id of a ready preview, the kind `full` or `metadata`, the absolute path of the target file, the entered metadata and the archiving options, start the run in the background and answer 202 with its `runId`. It SHALL answer 400 for a malformed request, 404 for a preview that is unknown or not ready, and 422 with the type `urn:siard-suite:target-not-writable` when the target's folder is missing or not writable.

#### Scenario: Run starts
- **GIVEN** a ready preview of a PostgreSQL database and an empty, writable folder
- **WHEN** a run of kind `full` with a target in that folder is posted
- **THEN** the answer is 202 with a `runId`

#### Scenario: Invalid request
- **WHEN** a run is posted with the kind `partial`, a relative path, a folder as the path, or without a data owner or time of origin
- **THEN** each answer is 400 and no file is written

#### Scenario: Preview not ready
- **WHEN** a run is posted for an unknown preview, a closed one, or one that is still loading
- **THEN** each answer is 404 and no file is written

#### Scenario: Target folder missing or read-only
- **WHEN** a run is posted whose target's folder does not exist or may not be written
- **THEN** the answer is 422 with the type `urn:siard-suite:target-not-writable`, and the preview stays ready

#### Scenario: Target is open
- **GIVEN** `sample.siard` open in SIARD Suite
- **WHEN** a run with that file as the target is posted
- **THEN** the answer is 409 with the type `urn:siard-suite:target-open` and the file's bytes are unchanged

#### Scenario: Start without a session
- **WHEN** a run is posted without a valid session
- **THEN** the answer is 401 and no file is written

### Requirement: Content of a full archive

A run of kind `full` SHALL write all schemas, tables and records the database user can read, with the entered metadata and the preview's database name. Metadata the user did not enter SHALL be as in an archive written without it. With "Archive views as tables", the views SHALL be archived as tables with their records. Queries SHALL NOT be limited in time.

#### Scenario: Records and metadata are written
- **GIVEN** a PostgreSQL database `customers_db` with table `customer` holding 3 records
- **WHEN** a full run with data owner `City archive` and time of origin `1998-2020` is done
- **THEN** the written file opens as a SIARD archive with database name `customers_db`, data owner `City archive`, time of origin `1998-2020` and 3 records in `customer`

#### Scenario: Views as tables
- **GIVEN** a database with the view `active_customer` that returns 2 records
- **WHEN** a full run with "Archive views as tables" is done
- **THEN** the archive has a table `active_customer` with 2 records
- **AND** without that option it has the view and no such table

#### Scenario: Slow query
- **GIVEN** a view whose query takes 35 seconds, archived as a table
- **WHEN** the full run ends
- **THEN** its state is `done`

#### Scenario: Content is not disclosed without a session
- **GIVEN** a full run that is done
- **WHEN** `GET /api/archive-runs/{runId}` is sent without a valid session
- **THEN** the answer is 401 and contains no path, metadata value or table name

### Requirement: Save only the metadata

A run of kind `metadata` SHALL write the preview's structure with the entered metadata and without records. It SHALL ignore the folder for large objects and "Archive views as tables": the folder SHALL stay unchanged and SHALL NOT be named in the file.

#### Scenario: Metadata file is written
- **GIVEN** a ready preview of a database whose table `customer` holds 3 records
- **WHEN** a run of kind `metadata` with data owner `City archive` is done
- **THEN** the written file opens as a SIARD archive with that data owner and the table `customer`, and holds no record

#### Scenario: Options are ignored
- **GIVEN** a chosen folder for large objects and "Archive views as tables" checked
- **WHEN** a run of kind `metadata` is done
- **THEN** the folder's contents are unchanged, the file names no folder for large objects, and views are views

#### Scenario: Metadata run without a session
- **WHEN** a run of kind `metadata` is posted without a valid session
- **THEN** the answer is 401 and no file is written

### Requirement: The target file is complete or untouched

The target path SHALL only ever hold a complete archive or what was there before the run. After a run that failed or was cancelled, no file or folder the run created SHALL be left, neither next to the target, in the folder for large objects, nor in the temporary folder.

#### Scenario: Existing file is replaced at the end
- **GIVEN** an existing file `old.siard` as the target of a full run
- **WHEN** the run is still running
- **THEN** the bytes of `old.siard` are unchanged
- **WHEN** the run is done
- **THEN** `old.siard` opens as the new archive and no `.part` file is left

#### Scenario: Cancelled run leaves nothing
- **GIVEN** a running full run into a folder that holds `notes.txt` and the existing target `old.siard`
- **WHEN** the run is cancelled and its state is `cancelled`
- **THEN** the folder holds only `notes.txt` and `old.siard`, both with unchanged bytes

#### Scenario: Failed run leaves nothing
- **GIVEN** a full run that fails while a table with large objects is read
- **WHEN** its state is `failed`
- **THEN** neither the target nor a `.part` file exists, and the temporary folder holds no file of the run

#### Scenario: Rejected start leaves nothing
- **WHEN** a run is posted without a valid session, with an existing file as the target
- **THEN** the answer is 401, that file's bytes are unchanged and no `.part` file exists

### Requirement: Large objects in the chosen folder

With a folder for large objects, a full run SHALL write the large objects of each column that holds them to `<schema>/<table>/<column>/` below that folder, with names valid on Windows, macOS and Linux, and SHALL name the folder in the archive as a `file:` URI. The folder's path SHALL be used exactly as chosen, including spaces and upper and lower case.

#### Scenario: Large objects are written to the folder
- **GIVEN** the empty folder `Large Objects` and a table `customer` whose column `photo` holds one object of 10,000 bytes
- **WHEN** a full run with that folder is done
- **THEN** `Large Objects/public/customer/photo/` holds one file with the same 10,000 bytes
- **AND** the archive names the folder as a `file:` URI that resolves to it

#### Scenario: Names not allowed in file names
- **GIVEN** a table named `a/b:c` with a large-object column
- **WHEN** a full run with a folder for large objects is done
- **THEN** the table's subfolder is `a_b_c`, and nothing is written outside the chosen folder

#### Scenario: Folder missing or read-only
- **WHEN** a full run is posted with a folder for large objects that does not exist or may not be written
- **THEN** the answer is 422 with the type `urn:siard-suite:lob-folder-not-writable` and no file is written

#### Scenario: Large objects without a session
- **WHEN** a full run with a folder for large objects is posted without a valid session
- **THEN** the answer is 401 and the folder is unchanged

### Requirement: Existing large objects are never overwritten

If a subfolder the run would write to exists already in the folder for large objects, no record SHALL be archived and nothing in the folder SHALL change. The start SHALL be refused with 409 and the type `urn:siard-suite:lob-folder-exists`, naming the subfolder. If only the run itself finds it, the run SHALL fail with the problem `lob-folder-exists`.

#### Scenario: Subfolder exists
- **GIVEN** a folder that holds `public/customer/photo/record0.bin`
- **WHEN** a full run with that folder is posted
- **THEN** the answer is 409 with the type `urn:siard-suite:lob-folder-exists` naming `public/customer/photo`, and the file is unchanged

#### Scenario: Subfolder of a view
- **GIVEN** a folder that holds `public/customer_view/photo/`, and "Archive views as tables" checked
- **WHEN** a full run with that folder is started
- **THEN** its state becomes `failed` with the problem `lob-folder-exists` before a record is read, and the folder is unchanged

#### Scenario: Other content in the folder
- **GIVEN** a folder that holds `notes.txt` and `public/orders/scan/`
- **WHEN** a full run whose only large-object column is `public.customer.photo` is cancelled
- **THEN** the folder holds only `notes.txt` and `public/orders/scan/`

#### Scenario: Existing folder without a session
- **WHEN** a full run with a folder that holds `public/customer/photo/` is posted without a valid session
- **THEN** the answer is 401 and does not name the subfolder

### Requirement: Run state for every window

Each `/api/events` stream SHALL send, after `connected`, an event of type `archiveRun` with the current run or `null`, and again after each change. The run SHALL have its id, database name, kind, path and whether it was seen, and be `running` with phase, `percent`, current table, tables done and tables in total, or finally `done`, `failed` with a `problem`, or `cancelled`. Within a phase, `percent` SHALL never decrease.

#### Scenario: Progress until done
- **GIVEN** an open event stream and a started full run of a database with 2 tables
- **WHEN** the run ends
- **THEN** the stream has sent `running` states with percentages from 0 to 100, then one `done` state

#### Scenario: New window
- **GIVEN** a running run
- **WHEN** a second window opens its event stream
- **THEN** the second event is `archiveRun` with the current state of that run

#### Scenario: No run
- **GIVEN** an agent that has had no run
- **WHEN** an event stream is opened
- **THEN** the second event is `archiveRun` with `null` as the run

#### Scenario: Entered values are not broadcast
- **GIVEN** a run started with data owner `City archive`
- **WHEN** its events are read
- **THEN** none contains `City archive`

#### Scenario: Run state without a session
- **GIVEN** a running run
- **WHEN** `/api/events` is requested without a valid session
- **THEN** the answer is 401 and contains no run

### Requirement: Read a run

`GET /api/archive-runs/{runId}` SHALL answer 200 with the run's state, path, entered metadata and options and, once a full run is done, the number of records in total and per table. An ended run SHALL stay readable until another run starts or the agent exits. An unknown id SHALL be answered 404.

#### Scenario: Records of a finished run
- **GIVEN** a full run that is done, of tables `customer` with 3 and `orders` with 5 records
- **WHEN** the run is requested
- **THEN** the answer is 200 with 8 records in total, 3 for `customer` and 5 for `orders`

#### Scenario: Replaced run
- **GIVEN** an ended run `R` and a run started after it
- **WHEN** `R` is requested
- **THEN** the answer is 404

#### Scenario: Read without a session
- **WHEN** a run is requested without a valid session
- **THEN** the answer is 401 and contains no metadata value

### Requirement: Cancel a run

`DELETE /api/archive-runs/{runId}` SHALL answer 204 and stop a running run, whose state becomes `cancelled` once everything it wrote is deleted. If the database is still busy with a query 10 seconds after the request, the agent SHALL close the connection to end it. Cancelling an ended run SHALL answer 204 and change nothing.

#### Scenario: Cancel while records are read
- **GIVEN** a full run in the phase `records`
- **WHEN** it is cancelled
- **THEN** the answer is 204 and its state becomes `cancelled`
- **AND** the preview's archive is still readable and its connection open

#### Scenario: Cancel during a long query
- **GIVEN** a full run whose current query takes 60 seconds
- **WHEN** it is cancelled
- **THEN** its state is `cancelled` within 20 seconds and the connection is closed

#### Scenario: Cancel after the end
- **GIVEN** a run that is done
- **WHEN** it is cancelled
- **THEN** the answer is 204, the state stays `done` and the file stays

#### Scenario: Cancel without a session
- **WHEN** a running run is cancelled without a valid session
- **THEN** the answer is 401 and the run goes on

### Requirement: Database connection of a run

A run SHALL use the preview's connection, and the archive idle timeout SHALL NOT close it during the run. Once a full run is done, the agent SHALL close the preview and its connection. After a cancelled or failed run and after a run of kind `metadata`, both SHALL stay open, and the idle timeout SHALL start again. If the connection no longer works, the agent SHALL close the preview.

#### Scenario: Run longer than the idle timeout
- **GIVEN** an archive idle timeout of 30 minutes and a full run that takes 31 minutes
- **WHEN** no window sends a request meanwhile
- **THEN** the run is done

#### Scenario: Closed after success
- **GIVEN** a full run that is done
- **WHEN** the preview's archive is requested
- **THEN** the answer is 404, the database connection is closed and the preview's temporary file no longer exists

#### Scenario: Try again after a cancel
- **GIVEN** a cancelled full run
- **WHEN** another run of the same preview is posted
- **THEN** the answer is 202, without the password being sent again

#### Scenario: Connection broken
- **GIVEN** a full run whose database is shut down while records are read
- **WHEN** its state is `failed`
- **THEN** the preview's archive is answered 404

#### Scenario: Connection stays open without a session
- **GIVEN** a cancelled full run
- **WHEN** another run of its preview is posted without a valid session
- **THEN** the answer is 401 and the preview stays ready

### Requirement: One run at a time

While a run is running, the agent SHALL refuse another run with 409 and the type `urn:siard-suite:archive-run-running`.

#### Scenario: Second run
- **GIVEN** a running run
- **WHEN** another run is posted
- **THEN** the answer is 409 with the type `urn:siard-suite:archive-run-running` and the first run goes on

#### Scenario: Two runs at the same moment
- **GIVEN** a ready preview
- **WHEN** two windows post a run of it at the same time
- **THEN** exactly one answer is 202 and the other is 409

#### Scenario: Second run without a session
- **GIVEN** a running run
- **WHEN** another run is posted without a valid session
- **THEN** the answer is 401 and does not say that a run is running

### Requirement: Failures name their cause

A failed run SHALL carry one problem: `connection-lost`, `access-denied` when the database refuses to read, `disk-full`, `target-not-writable`, `lob-folder-exists` or `other`, and the table that was being read, if any. No event, answer or log entry SHALL contain the password or the text of a database driver's message.

#### Scenario: Connection lost
- **GIVEN** a full run that reads table `orders`
- **WHEN** the database is shut down
- **THEN** the state is `failed` with the problem `connection-lost` and the table `orders`

#### Scenario: Table may not be read
- **GIVEN** a database user without the right to read table `salary`
- **WHEN** a full run reaches that table
- **THEN** the state is `failed` with the problem `access-denied` and the table `salary`

#### Scenario: Nothing leaks
- **GIVEN** a log capture, a preview started with the password `S3cret-run!` and a driver error whose message contains it
- **WHEN** the run fails
- **THEN** neither the events, the run's answer nor a log entry contains `S3cret-run!`

#### Scenario: Failure without a session
- **GIVEN** a failed run
- **WHEN** it is requested without a valid session
- **THEN** the answer is 401 and contains no `problem`

### Requirement: Run page while running

`/archive/run/{runId}` SHALL show for a running run the database name, what it is doing and a progress bar, and Cancel as the only action. While records are read, it SHALL also show the current table and "n of m tables". The texts SHALL be in the interface language. Reloading the page SHALL show the run's current state.

#### Scenario: Progress is shown
- **GIVEN** a running run at 58 percent with table `orders`, 3 of 12 tables done
- **WHEN** its page is shown
- **THEN** the progress bar shows 58 percent and the page shows `orders` and "3 of 12 tables"
- **AND** the action bar shows Cancel, and neither Back nor another action

#### Scenario: Structure is read
- **GIVEN** a running full run in the phase `structure` at 40 percent
- **WHEN** its page is shown
- **THEN** it says "Reading the database structure", the progress bar shows 40 percent, and no table and no table count are shown

#### Scenario: Metadata is saved
- **GIVEN** a running run of kind `metadata`
- **WHEN** its page is shown
- **THEN** it says "Saving metadata" with a progress bar without a percentage, and shows no table and no table count

#### Scenario: Reload and window focus
- **GIVEN** the page of a running run
- **WHEN** the user reloads it, or the window loses and regains focus
- **THEN** it shows the run's current progress and the run goes on

#### Scenario: Another window cancels the run
- **GIVEN** the page of a running run in two windows
- **WHEN** the run is cancelled in one window
- **THEN** both windows show the metadata page with the entered values

#### Scenario: Unknown run
- **WHEN** the page of an unknown run is opened
- **THEN** it says in the interface language that the run is no longer available, and offers Home

#### Scenario: Narrow run page
- **GIVEN** a 360 by 800 CSS-pixel viewport and a table name of 60 characters
- **WHEN** the page of a running run and later its result are shown
- **THEN** the page scroll width is no greater than the viewport width and every action is reachable

#### Scenario: Run page without a session
- **GIVEN** the agent answers the page's requests with 401
- **WHEN** the run page is shown
- **THEN** the localized missing-session message is shown, and no progress, path or table name
- **AND** no launch token appears in the address bar or in any request

### Requirement: Cancel on the run page

Cancel SHALL open a confirmation dialog. Confirming SHALL send `DELETE` for the run and show that it is being cancelled until it has ended; then the metadata page SHALL be shown. Dismissing SHALL let the run go on.

#### Scenario: Confirmed cancel
- **GIVEN** the page of a running run
- **WHEN** the user activates Cancel and confirms
- **THEN** a `DELETE` request for the run is sent, and the page shows "Cancelling…" and a disabled Cancel
- **WHEN** the run's state is `cancelled`
- **THEN** the route is the metadata page of its preview

#### Scenario: Dismissed cancel
- **GIVEN** the page of a running run
- **WHEN** the user activates Cancel and dismisses the dialog
- **THEN** no `DELETE` request is sent and the page shows the progress

#### Scenario: Run ends while the dialog is open
- **GIVEN** the open confirmation dialog
- **WHEN** the run's state becomes `done`
- **THEN** the dialog is closed and the result is shown

#### Scenario: Cancel after the session was lost
- **GIVEN** the page of a running run
- **WHEN** the user confirms Cancel and the request is answered 401
- **THEN** the localized missing-session message is shown and no metadata value

### Requirement: Result of a run

Once a run is done, its page SHALL show the file's absolute path with "Show in file browser", and the actions "Open archive" and, as the main one, "Home". A full run SHALL also show the number of records in total and for each table, formatted in the interface language. A run of kind `metadata` SHALL say that the metadata was saved, show no counts and also offer "Back to metadata".

#### Scenario: Result of a full run
- **GIVEN** a done run of `customer` with 1,200 and `orders` with 11,145 records into `/data/mydb.siard`
- **WHEN** its page is shown in German
- **THEN** it shows the total 12345 and both counts with the thousands separator of that language, and `/data/mydb.siard`

#### Scenario: Show in file browser
- **GIVEN** the result page
- **WHEN** the user activates "Show in file browser"
- **THEN** the path is posted to `/api/files/reveal`
- **AND** if that is answered 503, the page says that the file browser could not be opened

#### Scenario: Open the archive
- **GIVEN** the result page
- **WHEN** the user activates "Open archive"
- **THEN** the file is opened as by Open on the start page, the route is `/archives/{archiveId}` and the file is in the recent files

#### Scenario: File moved meanwhile
- **GIVEN** the result page of a file that was deleted after the run
- **WHEN** the user activates "Open archive" or "Show in file browser"
- **THEN** the page says that the file was not found, and stays

#### Scenario: Result of saving the metadata
- **GIVEN** a done run of kind `metadata`
- **WHEN** its page is shown
- **THEN** it says that the metadata was saved and shows the path and no number of records
- **WHEN** the user activates "Back to metadata"
- **THEN** the metadata page shows the entered values, and "Archive database" is enabled

#### Scenario: Result without a session
- **GIVEN** a done run whose request is answered 401
- **WHEN** its page is shown
- **THEN** the localized missing-session message is shown, and no path, table name or number of records

### Requirement: Failure is shown

The page of a failed run SHALL say that archiving failed, the reason in the interface language, the table if known, and that no file was saved. Its actions SHALL be Home and, as the main one, "Back to metadata".

#### Scenario: Reason and way back
- **GIVEN** a run that failed with `disk-full` while reading `orders`
- **WHEN** its page is shown in each of de, fr, it and en
- **THEN** it says that the disk is full, names `orders` and says that no file was saved, without a raw translation key

#### Scenario: Other failure
- **GIVEN** a run that failed with `other`
- **WHEN** its page is shown
- **THEN** it refers to the log file and links to `/log`

#### Scenario: Failure without a session
- **GIVEN** a failed run whose request is answered 401
- **WHEN** its page is shown
- **THEN** the localized missing-session message is shown and no reason

### Requirement: Entered values return after a run

When the user comes back from a run to the metadata page, every value and option entered before the run SHALL be shown, also if the wizard was left or the page reloaded meanwhile. If the preview was closed, the page SHALL list these values for copying. The values SHALL NOT be written to a file other than the archive or to browser storage.

#### Scenario: Back after leaving the wizard
- **GIVEN** a run started with data owner `City archive` and "Archive views as tables", after which the user opened the start page
- **WHEN** the run fails, and the user opens it from the header and activates "Back to metadata"
- **THEN** the metadata page shows `City archive` and the checked option

#### Scenario: Preview closed by the failure
- **GIVEN** a run started with data owner `City archive` that failed with `connection-lost`
- **WHEN** the user activates "Back to metadata"
- **THEN** the page says that the connection to the database was closed and lists the data owner with `City archive`

#### Scenario: Nothing in browser storage
- **GIVEN** the page of a failed run
- **WHEN** local storage and session storage are read
- **THEN** neither contains an entered value

#### Scenario: Values are not returned without a session
- **GIVEN** a failed run started with data owner `City archive`
- **WHEN** the run is requested without a valid session
- **THEN** the answer is 401 and does not contain `City archive`

### Requirement: Run indicator in the header

While a run is running, the app's header SHALL show that it is archiving, and the percentage, on every page except the run's own. After a done or failed run it SHALL show the result until the user opens the run's page or dismisses it, in any window. Its tooltip and accessible name SHALL contain the database name. Activating it SHALL open the run's page. A cancelled run SHALL NOT be shown.

#### Scenario: Progress on another page
- **GIVEN** a running run of `mydb` at 58 percent
- **WHEN** the user opens the start page
- **THEN** the header shows "Archiving 58 %", hovering or keyboard-focusing it shows a tooltip with `mydb`, and the run goes on
- **WHEN** the user activates the indicator
- **THEN** the run's page is shown and the header shows no indicator

#### Scenario: Result until seen
- **GIVEN** a run that ends as `done` while the user is on the start page
- **WHEN** the start page is reloaded
- **THEN** the header still shows "Archiving done"
- **WHEN** the user opens the run's page and returns to the start page
- **THEN** the header shows no indicator

#### Scenario: Saved metadata in the header
- **GIVEN** a run of kind `metadata` that ends as `done` while the user is on the start page
- **WHEN** the header is shown
- **THEN** it shows "Metadata saved"

#### Scenario: Dismissed in another window
- **GIVEN** two windows that show the indicator of a failed run
- **WHEN** the user dismisses it in one window
- **THEN** it disappears in both

#### Scenario: Result seen on the run's page
- **GIVEN** the run's page
- **WHEN** the run ends as `done` and the user then opens the start page
- **THEN** the header shows no indicator

#### Scenario: Narrow header
- **GIVEN** a 360 by 800 CSS-pixel viewport and a database name of 60 characters
- **WHEN** the start page is shown during a run
- **THEN** the header shows the percentage, the home link and the menus, and the page scroll width is no greater than the viewport width
- **AND** the indicator's accessible name contains the database name

#### Scenario: Header without a session
- **GIVEN** a running run and a window without a valid session
- **WHEN** a page is shown
- **THEN** the header shows no indicator and no database name

### Requirement: Closing the window during a run

While a run is running, closing or reloading a window SHALL make the browser ask first; navigating inside the app SHALL NOT ask. When the agent exits, because no window is connected or it is stopped, it SHALL first cancel the run and delete what it wrote.

#### Scenario: Browser asks
- **GIVEN** a running run and the start page
- **WHEN** the user closes or reloads the window
- **THEN** the browser asks for confirmation
- **WHEN** the run has ended
- **THEN** closing the window asks nothing

#### Scenario: Navigation does not ask
- **GIVEN** the page of a running run
- **WHEN** the user activates the home link or the browser's back button
- **THEN** no dialog is shown, the page changes and the run goes on

#### Scenario: Last window closed
- **GIVEN** a running full run and one open window
- **WHEN** the window is closed and the grace period passes
- **THEN** the agent exits, and neither the target nor a `.part` file nor a folder of the run exists

#### Scenario: Reload within the grace period
- **GIVEN** a running run and one window
- **WHEN** the window is reloaded
- **THEN** the run goes on and the page shows its progress

#### Scenario: Requests without a session do not keep the run alive
- **GIVEN** a running run whose last window was closed
- **WHEN** only requests without a valid session arrive during the grace period
- **THEN** each is answered 401, the agent exits and the run's files are deleted
