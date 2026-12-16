# local-web-archive-inspection Specification

## Purpose

Lets the user of the local web app open a SIARD archive on their computer by its absolute path, read in place by the agent, and browse it with the shared archive views.

## Requirements

### Requirement: Open an archive from a local path

`POST /api/archive-files` with `{"path": <absolute path>}` SHALL register the file in place in the agent's archive scope and answer 201 with its `archiveId`. The file SHALL NOT be copied, moved, changed or deleted, also not when the archive is closed; only a save the user confirmed (see `archive-metadata-editing`) SHALL change it.

#### Scenario: Valid archive
- **GIVEN** a valid local session and a valid SIARD archive at an absolute path
- **WHEN** the client posts that path to `/api/archive-files`
- **THEN** the agent answers 201 with an `archiveId`
- **AND** `GET /api/archives/{archiveId}` answers 200 with the archive's `dbName`
- **AND** after `DELETE /api/archives/{archiveId}` the file still exists with unchanged content

#### Scenario: Unusable path or file
- **GIVEN** a valid local session
- **WHEN** the client posts a relative path, a path that does not exist, a folder, or an existing file that is not a SIARD archive
- **THEN** the agent answers 400, 404, 400 or 422 respectively with problem details and returns no `archiveId`
- **AND** when the open-archive limit is reached, the agent answers 429 and no open archive is closed

#### Scenario: Opening needs a session
- **GIVEN** a request without a valid session cookie
- **WHEN** it posts the path of a valid archive to `/api/archive-files`
- **THEN** the agent answers 401 and registers no archive

#### Scenario: Browsing never changes the file
- **GIVEN** a valid local session and an opened, editable archive
- **WHEN** the user changes fields, moves between pages, discards and closes the archive
- **THEN** the file's bytes are unchanged

### Requirement: Inspect workflow

Choosing a `.siard` file in the chooser started from the `/open` page, or selecting one of its recent files, SHALL open it and navigate to `/archives/{archiveId}`, which shows the archive with the shared archive browse views, with editing enabled, below the desktop's title "Data" and its hint to the tree on the left. A Close action SHALL close the archive and return to `/`; with unsaved changes it SHALL first ask as described in "Leaving an archive with unsaved changes".

#### Scenario: Inspect an archive
- **GIVEN** a valid local session and the chooser opened from the `/open` page
- **WHEN** the user chooses a valid `.siard` file
- **THEN** the route becomes `/archives/{archiveId}` and the archive's schemas are shown
- **AND** activating Close without unsaved changes sends `DELETE /api/archives/{archiveId}` and the route becomes `/`

#### Scenario: Title and hint
- **GIVEN** a valid local session and an open archive
- **WHEN** the user visits `/archives/{archiveId}`
- **THEN** the page shows the level-1 heading "Data" and the text "You can access the contents of the archive file via the tree on the left." in the interface language, above the browse views

#### Scenario: Archive cannot be opened or is gone
- **GIVEN** a valid local session
- **WHEN** the user chooses a file the agent answers with 422 (or 429, or another error), or visits `/archives/{archiveId}` for an archive that was closed or evicted
- **THEN** an error in the current interface language says the file cannot be opened as a SIARD archive (422), that too many archives are open (429), that the archive could not be opened (other errors), or that it is no longer open
- **AND** a failed open leaves the user on the `/open` page; on the archive page, a link leads back to `/`

#### Scenario: Inspect without a session
- **GIVEN** the session of the window is no longer valid
- **WHEN** the user visits `/archives/{archiveId}`
- **THEN** the archive request is answered 401 and the page shows the warning that the window is no longer connected to SIARD Suite
- **AND** no archive content and no Close action are shown

#### Scenario: No path in the address bar
- **GIVEN** a valid local session and a network-request recorder
- **WHEN** the user inspects an archive
- **THEN** the archive's file path appears neither in the address bar nor in any request URL; it is sent only in the body of `POST /api/archive-files`

### Requirement: Save as writes a new archive file

`POST /api/archive-files/{archiveId}/save-as` with `{"path": <absolute path>, "revision", "changes": [...]}` SHALL copy the current archive file to `path` with the suffix `.part`, write the changes into the copy, rename it to `path`, open the copy in the original archive's place, add it to the recent files and answer 201 with its `archiveId`. The original file SHALL only be read; its archive SHALL be closed once the copy is open. The changes are checked as for Save.

#### Scenario: Save as a new file
- **GIVEN** a valid local session and an opened copy of `sample.siard` at `a.siard`, with a changed database description
- **WHEN** the user activates Save as and chooses `b.siard` in the chooser's save mode
- **THEN** the agent answers 201 with a new `archiveId` and the route becomes `/archives/{newId}`, showing the new description without a "changed" dot
- **AND** `a.siard`'s bytes are unchanged, `b.siard` holds the new description, and `b.siard` is the first recent file

#### Scenario: The target name appears only when complete
- **GIVEN** an opened archive at `a.siard` with a change, and an existing file `b.siard`
- **WHEN** a save-as request to `b.siard` is running, and when it fails after the copy has started
- **THEN** while it runs, `b.siard.part` exists and `b.siard` still has its old bytes
- **AND** after the failure, `b.siard.part` does not exist and `b.siard` still has its old bytes

#### Scenario: Copy that cannot be opened
- **GIVEN** an opened archive at `a.siard` with a change
- **WHEN** a save-as request writes `b.siard`, which then cannot be opened as an archive
- **THEN** the agent answers 500 with a cause and `a.siard`'s archive stays open

#### Scenario: Unusable target
- **GIVEN** an opened archive at `a.siard` and another opened archive at `c.siard`
- **WHEN** the client posts as `path` a relative path, `a.siard`, or `c.siard`
- **THEN** the agent answers 400, 422 or 409 respectively with problem details, writes no file and keeps both archives open
- **AND** for a SIARD 1.0 archive the agent answers 422 and writes no file

#### Scenario: Target open in the app
- **GIVEN** an edited archive at `a.siard` and another archive at `c.siard` open in the app
- **WHEN** the user activates Save as and chooses `c.siard`
- **THEN** the save-as request is answered 409, the error dialog says that `c.siard` is open in SIARD Suite and another name must be chosen, and after OK the draft is unchanged

#### Scenario: Save as needs a session
- **GIVEN** an opened archive
- **WHEN** a save-as request is sent without a valid session
- **THEN** the agent answers 401, creates no file at `path` and the original archive stays open

### Requirement: Save as tells when the file changed meanwhile

When the archive file changed since `revision`, save-as SHALL answer 409 with the problem type `urn:siard-suite:archive-changed` and write nothing, unless the request sets `"acceptChangedFile": true`. The app SHALL then explain that the new file is made from the current content with the user's changes applied, and offer Cancel, Discard and reload, and Continue. Save as chosen in the conflict dialog SHALL set `acceptChangedFile` directly.

#### Scenario: Continue after the explanation
- **GIVEN** tab A saved a change of the database description, and tab B has a changed table description and its old `revision`
- **WHEN** the user activates Save as in tab B, chooses `b.siard`, and then activates Continue in the explanation dialog
- **THEN** the first request is answered 409 with the problem type `urn:siard-suite:archive-changed` and `b.siard` does not exist
- **AND** the second request sets `acceptChangedFile` and is answered 201, and `b.siard` holds A's database description and B's table description

#### Scenario: From the conflict dialog, and cancel
- **GIVEN** tab B shows the conflict dialog after a refused Save
- **WHEN** the user activates Save as and chooses `b.siard`, or in another run cancels the explanation dialog of an initial Save as
- **THEN** the first case sends one save-as request with `acceptChangedFile` true and shows no explanation dialog
- **AND** in the second case no file is written and the draft is unchanged

#### Scenario: Unchanged file needs no explanation, and a lost session
- **GIVEN** an archive whose file is unchanged since `revision`
- **WHEN** Save as is requested with a valid session, and in another run without one
- **THEN** the first is answered 201 without any explanation dialog
- **AND** the second is answered 401, not 409, and no file is created

### Requirement: Leaving an archive with unsaved changes

Every navigation inside the app that leaves `/archives/{archiveId}/…` (Close, the app's own links such as the app bar's, the browser's back and forward) SHALL with unsaved changes first ask in a dialog with Stay, Discard, Save as and Save. Navigations within the archive SHALL not ask. Stay SHALL keep the page and the draft; Discard SHALL drop the draft and continue; Save and Save as SHALL go through their usual dialogs and continue only after a successful save.

#### Scenario: Leave and discard
- **GIVEN** an archive page with one changed field
- **WHEN** the user activates Close and then Discard
- **THEN** `DELETE /api/archives/{archiveId}` is sent, the route becomes `/` and the file's bytes are unchanged

#### Scenario: Back asks
- **GIVEN** the user came from `/open` to an archive page and changed one field
- **WHEN** the user goes back in the browser and chooses Stay
- **THEN** the route stays `/archives/{archiveId}/…` and the changed field keeps its text
- **AND** when the user goes back again and chooses Discard, the route becomes `/open` and the file's bytes are unchanged

#### Scenario: Moving within the archive does not ask
- **GIVEN** an archive page with one changed field
- **WHEN** the user selects another table in the structure tree, then goes back in the browser
- **THEN** no dialog is shown, each route stays below `/archives/{archiveId}` and the draft keeps its change

#### Scenario: Save as from the leave dialog
- **GIVEN** an archive page of a copy of `sample.siard` with one changed field
- **WHEN** the user follows the app bar's home link, chooses Save as and a new file name
- **THEN** the new file holds the change, the original file's bytes are unchanged, the route becomes `/` and `DELETE /api/archives/{newArchiveId}` is sent for the new file's archive

#### Scenario: Stay, and a failed save
- **GIVEN** an archive page with one changed field
- **WHEN** the user follows the app bar's home link and chooses Stay, or chooses Save, Overwrite and the save is answered 409
- **THEN** the route stays `/archives/{archiveId}/…`, the archive is not closed and the changed field keeps its text

#### Scenario: Still asking after a reload on focus
- **GIVEN** an archive page with one changed field
- **WHEN** the window loses and regains focus, so the archive's data is requested again, and the user then goes back in the browser
- **THEN** the leave dialog is shown and the changed field keeps its text

#### Scenario: Archive closed in another tab
- **GIVEN** the same archive is shown in tabs A and B, and B has one changed field
- **WHEN** the user goes back in tab A, which has no changes
- **THEN** A leaves without a dialog and the archive is closed
- **AND** tab B lists its unsaved change for copying, and going back in B shows no dialog, since nothing can be saved anymore

#### Scenario: Leaving after the session is lost
- **GIVEN** an archive page with a changed field and a lost session
- **WHEN** the user activates Close and then Save and Overwrite
- **THEN** the save request is answered 401, the page shows the session warning and the route stays on the archive page
- **AND** going back in the browser then shows no dialog, the route changes and no launch token appears in the address bar

### Requirement: The browser warns before a tab with unsaved changes is closed

While the draft of the shown archive has changes, closing or reloading the tab SHALL show the browser's own leave warning. Without changes it SHALL not.

#### Scenario: Warning with changes
- **GIVEN** an archive page with a changed field
- **WHEN** the tab is reloaded
- **THEN** the page's `beforeunload` event is cancelled, so the browser asks before leaving

#### Scenario: No warning without changes
- **GIVEN** an archive page without changes, or after Discard
- **WHEN** the tab is reloaded
- **THEN** the `beforeunload` event is not cancelled

#### Scenario: Session lost with changes
- **GIVEN** an archive page with a changed field whose next request was answered 401
- **WHEN** the tab is reloaded
- **THEN** the `beforeunload` event is not cancelled, since no save is possible anymore, and no launch token appears in the address bar

### Requirement: Leaving the archive page closes the archive

When a navigation inside the app leaves `/archives/{archiveId}/…`, the app SHALL close the archive with `DELETE /api/archives/{archiveId}` and continue whatever the answer. Navigations within the archive SHALL not close it. After Save as, whose request already replaces the archive with the new file's archive on the server, the app SHALL send no `DELETE` and keep the new archive open. Closing or reloading the tab and typing another address SHALL not close it.

#### Scenario: Back without changes closes the archive
- **GIVEN** the user came from `/open` to an archive page without changes
- **WHEN** the user goes back in the browser, or follows the app bar's home link instead
- **THEN** `DELETE /api/archives/{archiveId}` is sent once and the route becomes `/open` (or `/`)
- **AND** going forward to the archive page again shows that the archive is no longer open, with the link back to `/`

#### Scenario: Staying in the archive keeps it open
- **GIVEN** an archive page of a copy of `sample.siard`
- **WHEN** the user moves between tree entries, reloads the tab, or saves with Save as from the action bar
- **THEN** no `DELETE` request is sent for the shown archive
- **AND** after the reload the archive is shown again, and after Save as the route is `/archives/{newArchiveId}`, the tree's title is the new file's name and the old archive is no longer open (`GET /api/archives/{archiveId}` answers 404)

#### Scenario: Closing fails
- **GIVEN** an archive page whose archive was evicted meanwhile
- **WHEN** the user follows the app bar's home link
- **THEN** `DELETE /api/archives/{archiveId}` is answered 404 and the route still becomes `/`

#### Scenario: Leaving without a session
- **GIVEN** an archive page whose session is no longer valid
- **WHEN** the user goes back in the browser
- **THEN** the `DELETE` request is answered 401, the route still changes and no launch token appears in the address bar or in any request

### Requirement: The leave dialog checks Save and Save as like the action bar

The leave dialog's Save and Save as SHALL be disabled for the same reasons, and with the same tooltips, as in the action bar. A save SHALL send no request while one of these reasons applies, from whichever button it is started.

#### Scenario: Mandatory field empty
- **GIVEN** an archive page where the database name was cleared
- **WHEN** the user activates Close
- **THEN** the leave dialog's Save and Save as are disabled, and hovering or keyboard-focusing either shows "Fill in all mandatory fields." in the interface language
- **AND** activating either sends no request, and Stay and Discard work as usual

#### Scenario: File the agent may not write
- **GIVEN** an archive page of a read-only copy of `sample.siard` with one changed field
- **WHEN** the user goes back in the browser
- **THEN** the leave dialog's Save is disabled with the tooltip "The file cannot be written. Use Save as." and activating it sends no request
- **AND** Save as is enabled and writes the new file

#### Scenario: No dialog without a session
- **GIVEN** an archive page with a changed field whose last request was answered 401, so it shows the session warning and no Close
- **WHEN** the user goes back in the browser
- **THEN** no leave dialog is shown and no save request is sent, the route changes and no launch token appears in the address bar
