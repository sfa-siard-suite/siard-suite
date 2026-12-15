# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
