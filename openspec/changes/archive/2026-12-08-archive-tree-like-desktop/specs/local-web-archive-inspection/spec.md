## MODIFIED Requirements

### Requirement: Inspect workflow

Choosing a `.siard` file in the chooser started from the `/open` page, or selecting one of its recent files, SHALL open it and navigate to `/archives/{archiveId}`, which shows the archive with the shared archive browse views below the desktop's title "Data" and its hint to the tree on the left. A Close action SHALL close the archive and return to `/`.

#### Scenario: Inspect an archive
- **GIVEN** a valid local session and the chooser opened from the `/open` page
- **WHEN** the user chooses a valid `.siard` file
- **THEN** the route becomes `/archives/{archiveId}` and the archive's schemas are shown
- **AND** activating Close sends `DELETE /api/archives/{archiveId}` and the route becomes `/`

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
