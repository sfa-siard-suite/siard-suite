# local-web-recent-files Specification

## Purpose

Lets the user of the local SIARD Suite web app reopen recently opened SIARD archives from a list that survives restarts, and keep that list clean themselves.

## Requirements

### Requirement: Record opened archives

Every `POST /api/archive-files` answered 201 SHALL record the opened file as a recent file, keyed by its normalised absolute path, with the time of the open as its last-opened time. Opening a recorded file again SHALL update its last-opened time and SHALL NOT add a second entry. Failed opens SHALL record nothing. A failure to record SHALL NOT fail the open.

#### Scenario: Successful open is recorded
- **GIVEN** a valid local session, an empty recent-files list and a valid SIARD archive at an absolute path
- **WHEN** the client posts that path to `/api/archive-files` and the agent answers 201
- **THEN** `GET /api/recent-files` answers 200 with exactly one entry whose `path` is that path

#### Scenario: Reopening updates instead of duplicating
- **GIVEN** a valid local session and recorded archives A (opened first) and B (opened second)
- **WHEN** the client posts A's path again, and once more as a non-normalised spelling (e.g. with a `..` segment)
- **THEN** `GET /api/recent-files` answers 200 with exactly two entries, A first
- **AND** A's `openedAt` is later than B's

#### Scenario: Failed opens are not recorded
- **GIVEN** a valid local session and an empty recent-files list
- **WHEN** the client posts a relative path, a missing path, a folder and a file that is not a SIARD archive, answered 400, 404, 400 and 422
- **THEN** `GET /api/recent-files` answers 200 with an empty array

#### Scenario: Store failure does not block opening
- **GIVEN** a valid local session and a recent-files store that cannot be written
- **WHEN** the client posts the path of a valid SIARD archive to `/api/archive-files`
- **THEN** the agent answers 201 with an `archiveId`

#### Scenario: Opening without a session records nothing
- **GIVEN** a request without a valid session cookie
- **WHEN** it posts the path of a valid archive to `/api/archive-files`
- **THEN** the agent answers 401
- **AND** `GET /api/recent-files` with a valid session answers 200 without that path

### Requirement: List recent files

`GET /api/recent-files` SHALL return all recorded files, most recently opened first, with no limit on their number. Each entry SHALL carry an identifier, the absolute `path`, the `fileName`, the `folder` and the `openedAt` time. Listing SHALL NOT check whether the files still exist.

#### Scenario: Entries newest first
- **GIVEN** a valid local session and recorded files `/a/one.siard`, then `/b/two.siard` (paths in the agent's OS notation)
- **WHEN** `GET /api/recent-files` is requested
- **THEN** the response status is 200 with two entries, `two.siard` first
- **AND** the first entry has `fileName` `two.siard`, `folder` `/b` and a non-empty `id` and `openedAt`

#### Scenario: Missing file is still listed
- **GIVEN** a valid local session and a recorded file that was deleted from disk afterwards
- **WHEN** `GET /api/recent-files` is requested
- **THEN** the response status is 200 and the entry is still listed

#### Scenario: More entries than the JavaFX limit
- **GIVEN** a valid local session and 12 different recorded files
- **WHEN** `GET /api/recent-files` is requested
- **THEN** the response status is 200 with 12 entries

#### Scenario: List requires a session
- **GIVEN** the agent is running
- **WHEN** `GET /api/recent-files` is requested without a session cookie or with an invalid one
- **THEN** the response status is 401 with content type `application/problem+json` and no path in the body

### Requirement: Remove a recent file

`DELETE /api/recent-files/{id}` SHALL remove the entry with the given identifier from the list and answer 204. The file itself SHALL NOT be changed, moved or deleted. An unknown identifier SHALL be answered 404.

#### Scenario: Entry removed, file kept
- **GIVEN** a valid local session and a recorded file
- **WHEN** `DELETE /api/recent-files/{id}` is called with its identifier
- **THEN** the response status is 204
- **AND** `GET /api/recent-files` no longer lists it
- **AND** the file still exists with unchanged content

#### Scenario: Unknown identifier
- **GIVEN** a valid local session
- **WHEN** `DELETE /api/recent-files/{id}` is called with an identifier that does not exist
- **THEN** the response status is 404 with content type `application/problem+json`

#### Scenario: Remove requires a session
- **GIVEN** the agent is running and a recorded file
- **WHEN** `DELETE /api/recent-files/{id}` is called for it without a session cookie or with an invalid one
- **THEN** the response status is 401 with content type `application/problem+json`
- **AND** `GET /api/recent-files` with a valid session still lists it

### Requirement: Recent files persist across restarts

Recent files SHALL be stored in the same SQLite database as the saved connections, in the per-OS application-data directory, readable and writable only by the current user. They SHALL survive agent restarts.

#### Scenario: Persistence across restart
- **GIVEN** a recorded file and a running agent
- **WHEN** the agent is stopped and started again and `GET /api/recent-files` is requested with a valid session
- **THEN** the response status is 200 and the file is still listed

#### Scenario: Existing database without the recent-files table
- **GIVEN** a database file written by a version that stored only saved connections
- **WHEN** the agent starts and `GET /api/recent-files` and `GET /api/connections` are requested
- **THEN** both answer 200, the recent-files list is empty and the saved connections are unchanged

#### Scenario: Persisted list requires a session
- **GIVEN** the agent is running and a recorded file is stored in the database
- **WHEN** `GET /api/recent-files` is requested without a session cookie or with an invalid one
- **THEN** the response status is 401 with content type `application/problem+json`
- **AND** the body contains no path of the recorded file

#### Scenario: Store cannot be opened
- **GIVEN** a configured database path that cannot be created or opened
- **WHEN** `GET /api/recent-files` is requested with a valid session
- **THEN** the response status is 500 with content type `application/problem+json`
- **AND** the body contains no filesystem path

### Requirement: Open page

The `/open` route SHALL show a heading, a "Choose file…" action that starts the file chooser in open mode for `.siard` files and, below it, the recent files as a list styled like the saved connections. Each row SHALL show the file name and, below it, the folder and the last-opened time in the interface language. Selecting a row or choosing a file SHALL open that archive and navigate to `/archives/{archiveId}`. The page SHALL be localized in de, fr, it and en and usable on narrow viewports.

#### Scenario: Page shows chooser action and list
- **GIVEN** a valid local session and two recent files
- **WHEN** the user visits `/open`
- **THEN** the "Choose file…" action appears above the "Recently opened" list
- **AND** both files are listed newest first with file name, folder and last-opened time
- **AND** at a 360 CSS-pixel wide viewport the page scroll width is no greater than the viewport width

#### Scenario: Open from the list
- **GIVEN** the `/open` page listing a valid archive and a network-request recorder
- **WHEN** the user selects its row
- **THEN** `POST /api/archive-files` is sent with the entry's path in the body and the route becomes `/archives/{archiveId}`
- **AND** the path appears neither in the address bar nor in any request URL

#### Scenario: Second activation while opening
- **GIVEN** the `/open` page listing a valid archive
- **WHEN** the user selects its row and selects it again before `POST /api/archive-files` is answered
- **THEN** exactly one `POST /api/archive-files` is sent
- **AND** "Choose file…" and the rows are disabled until the answer arrives

#### Scenario: Open from the chooser
- **GIVEN** the `/open` page
- **WHEN** the user activates "Choose file…"
- **THEN** the chooser opens in open mode in the home folder, listing only folders and `.siard` files
- **AND** cancelling it keeps the route `/open`, sends no `POST` and returns focus to "Choose file…"

#### Scenario: Chooser without a session
- **GIVEN** the `/open` page whose session is no longer valid
- **WHEN** the user activates "Choose file…"
- **THEN** the chooser shows an error for the 401 answer and lists no entries
- **AND** no launch token appears in the address bar or in any request URL or payload

#### Scenario: Listed file cannot be opened
- **GIVEN** the `/open` page listing a file that was deleted from disk
- **WHEN** the user selects its row and the agent answers 404
- **THEN** the route remains `/open` and an error in the interface language says the archive could not be opened
- **AND** the entry is still listed

#### Scenario: Empty state
- **GIVEN** a valid local session and no recent files
- **WHEN** the user visits `/open`
- **THEN** an empty-state message is shown in the interface language
- **AND** "Choose file…" remains usable

#### Scenario: Open page without a session
- **GIVEN** the session of the window is no longer valid
- **WHEN** the user visits `/open`
- **THEN** the list request is answered 401 and the page shows the warning that the window is no longer connected to SIARD Suite
- **AND** no recent file is shown

### Requirement: Home action on the open page

The `/open` page SHALL end with a footer like the archive wizard's that offers a "Home" action. Activating it SHALL return to `/` without opening an archive.

#### Scenario: Home returns to the start page
- **GIVEN** the `/open` page
- **WHEN** the user activates "Home" in the footer
- **THEN** the route becomes `/` and no `POST /api/archive-files` is sent

#### Scenario: Home after a failed list load
- **GIVEN** the `/open` page whose `GET /api/recent-files` was answered 500
- **WHEN** the user activates "Home" in the footer
- **THEN** the route becomes `/` and the start page is shown

#### Scenario: Home without a session
- **GIVEN** the `/open` page whose session is no longer valid
- **WHEN** the user activates "Home" in the footer
- **THEN** the route becomes `/` and no `POST /api/archive-files` is sent
- **AND** no launch token appears in the address bar or in any request URL or payload

### Requirement: Remove from list on the open page

Each row on `/open` SHALL offer an accessible "Remove from list" action naming the file. Activating it SHALL send `DELETE /api/recent-files/{id}` without a confirmation dialog and remove the row. The action SHALL NOT open the archive.

#### Scenario: Remove a row
- **GIVEN** the `/open` page listing "customers.siard"
- **WHEN** the user activates its "Remove from list" action
- **THEN** a `DELETE /api/recent-files/{id}` request is sent, no dialog opens and no `POST /api/archive-files` is sent
- **AND** "customers.siard" is no longer listed

#### Scenario: Remove fails
- **GIVEN** the `/open` page listing "customers.siard"
- **WHEN** the user removes it and the agent answers 500
- **THEN** an error in the interface language says the entry could not be removed
- **AND** "customers.siard" is still listed

#### Scenario: Remove without a session
- **GIVEN** the `/open` page listing "customers.siard" whose session is no longer valid
- **WHEN** the user activates "Remove from list" and the agent answers 401
- **THEN** the page shows the warning that the window is no longer connected to SIARD Suite
- **AND** "customers.siard" is still listed
