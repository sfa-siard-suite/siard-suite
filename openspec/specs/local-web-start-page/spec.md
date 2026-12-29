# local-web-start-page Specification

## Purpose

Provide the local SIARD Suite web app with a responsive, localized overview of its four workflows, retaining the JavaFX start page's visual relationships without executing those workflows.

## Requirements

### Requirement: Responsive workflow overview

The local start route SHALL show the Archive, Open, Upload and Export workflow overview using the JavaFX screenshot's artwork, blue buttons, grey arrows, emphasized description verbs and central SIARD illustration. It SHALL preserve the existing web header and navigation, and rearrange vertically on narrow viewports without horizontal page scrolling. Text SHALL follow the existing interface-language selection.

#### Scenario: Desktop composition
- **GIVEN** an English browser at a 1280 by 800 CSS-pixel viewport
- **WHEN** the user visits `/` through a valid local launch
- **THEN** the source database and Archive button are left of the central SIARD illustration
- **AND** Upload and its database destination are above Export and its table-file destination on the right
- **AND** Open and the Display description are below the central illustration
- **AND** the descriptions read "Archive database and save in SIARD format.", "Display contents of a SIARD file." and "Upload contents of a SIARD file to a database or export data to a table."
- **AND** Archive, Display, Upload and export are emphasized within their descriptions
- **AND** the SIARD illustration has a shadow, the buttons are blue and neutral artwork and arrows are grey
- **AND** the existing SIARD Suite home link and app menu remain visible

#### Scenario: Narrow localized composition
- **GIVEN** a 360 by 800 CSS-pixel viewport
- **WHEN** the start page loads in each of de, fr, it and en
- **THEN** the overview uses a vertical arrangement instead of the desktop left-to-right composition
- **AND** all four buttons and all descriptions remain readable and reachable by vertical scrolling
- **AND** the page scroll width is no greater than its viewport width
- **AND** labels and descriptions are in the selected language without raw translation keys

#### Scenario: Untrusted query text is not page content
- **GIVEN** a valid local session
- **WHEN** the user visits `/?title=%3Cscript%3Ealert(1)%3C%2Fscript%3E`
- **THEN** the overview still shows its translated labels and descriptions
- **AND** the supplied title is neither inserted into the overview nor executed

### Requirement: Workflow visual feedback

Hovering or keyboard-focusing a workflow button SHALL highlight its associated artwork red. Archive, Upload and Export SHALL animate a dot from source to destination along their arrow. Open SHALL highlight only the central SIARD illustration. With no hovered or focused action, artwork SHALL return to neutral and dots SHALL be hidden. Reduced-motion preference SHALL suppress dot motion without removing highlighting.

#### Scenario: Hover action mappings
- **GIVEN** the start page is shown with no reduced-motion preference
- **WHEN** the pointer enters each action button in turn, leaving the previous button first
- **THEN** Archive highlights the source database and central SIARD illustration and animates its incoming-arrow dot
- **AND** Upload highlights the central SIARD illustration and destination database and animates its outgoing-arrow dot
- **AND** Export highlights the central SIARD illustration and table-file destination and animates its outgoing-arrow dot
- **AND** Open highlights only the central SIARD illustration and shows no dot
- **AND** artwork unrelated to the active action remains neutral

#### Scenario: Reset after interaction
- **GIVEN** an action has hover or keyboard-focus feedback
- **WHEN** neither the pointer nor keyboard focus remains on any action button
- **THEN** all artwork returns to neutral
- **AND** all dots are hidden and their animations stop

#### Scenario: Keyboard and reduced-motion feedback
- **GIVEN** the browser requests reduced motion
- **WHEN** the user tabs through the four workflow buttons
- **THEN** each button has a visible keyboard-focus indicator and the same red artwork mapping as hover
- **AND** no moving dot is displayed

#### Scenario: Feedback does not access local data
- **GIVEN** a valid local session and a network-request recorder
- **WHEN** the user hovers or focuses each workflow button
- **THEN** feedback issues no workflow API requests and opens no file picker
- **AND** feedback displays no filesystem paths, database credentials or launch tokens

### Requirement: Presentation-only workflow controls

The Upload workflow control SHALL be an accessible, named button with no workflow action. Activating it SHALL NOT navigate, open dialogs or file pickers, download files, or issue workflow API requests. Existing app menu navigation and agent lifecycle behavior SHALL remain unchanged.

#### Scenario: Pointer activation is inert
- **GIVEN** the start page and a valid local session
- **WHEN** the user clicks Upload
- **THEN** the route remains `/`, no dialog or file picker opens and no download starts
- **AND** no workflow API request is sent

#### Scenario: Keyboard activation is inert
- **GIVEN** the Upload button has keyboard focus
- **WHEN** the user activates it with Enter or Space
- **THEN** the route remains `/` and no workflow starts
- **AND** no dialog, file picker, download or workflow API request occurs

#### Scenario: Activation discloses no local information
- **GIVEN** a valid local session and a network-request recorder
- **WHEN** the user activates the Upload button
- **THEN** no filesystem paths or database credentials are requested or displayed
- **AND** no launch token is added to the address bar or request payloads

#### Scenario: Activation without a session stays inert
- **GIVEN** the start page whose session is no longer valid (every API request would be answered 401)
- **WHEN** the user activates Upload by pointer and keyboard
- **THEN** no request is sent, the route remains `/` and no dialog opens

#### Scenario: Existing navigation and lifecycle survive
- **GIVEN** the start page was opened through the local agent's launch link
- **WHEN** the user chooses Info in the app menu
- **THEN** the existing About page is displayed at `/about`
- **AND** the agent connection remains active while that application page is open

### Requirement: Archive workflow entry point

The Archive workflow control on the start page SHALL be an accessible, named button that navigates to the `/archive` connection picker route when activated by pointer or keyboard. While an archive run is running, it SHALL be disabled, and hovering or keyboard-focusing it SHALL show a tooltip in the interface language that names the database being archived and says that another can be archived when it has finished.

#### Scenario: Pointer activation navigates
- **GIVEN** the start page and a valid local session
- **WHEN** the user clicks the Archive button
- **THEN** the route becomes `/archive`

#### Scenario: Keyboard activation navigates
- **GIVEN** the Archive button has keyboard focus
- **WHEN** the user activates it with Enter or Space
- **THEN** the route becomes `/archive`

#### Scenario: Direct visit shows the picker
- **GIVEN** a valid local session
- **WHEN** the user requests `/archive` directly or reloads it
- **THEN** the connection picker page is displayed
- **AND** the existing SIARD Suite header and app menu remain visible

#### Scenario: Archive activation discloses no local information
- **GIVEN** the start page opened through the local agent's launch link and a network-request recorder
- **WHEN** the user activates the Archive button
- **THEN** the route becomes `/archive` with no query parameters
- **AND** no launch token appears in the address bar or in any request URL or payload

#### Scenario: Disabled during a run
- **GIVEN** a running run of `mydb`
- **WHEN** the user hovers or keyboard-focuses Archive on the start page
- **THEN** it is disabled and the tooltip "mydb is being archived. You can archive another database when it has finished." is shown
- **AND** activating it leaves the route at `/`

#### Scenario: Enabled again when the run ends
- **GIVEN** the start page during a run
- **WHEN** the run ends as done, failed or cancelled
- **THEN** Archive navigates to `/archive` again without a reload of the page

#### Scenario: Start page without a session during a run
- **GIVEN** a running run and a window without a valid session
- **WHEN** the start page is shown
- **THEN** no tooltip names the database being archived

### Requirement: Open workflow entry point

The Open workflow control on the start page SHALL be an accessible, named button that navigates to the `/open` route when activated by pointer or keyboard. It SHALL NOT start the file chooser or send a request itself; the chooser is started from the `/open` page.

#### Scenario: Activation opens the chooser
- **GIVEN** the start page and a valid local session
- **WHEN** the user clicks Open, or activates it with Enter or Space
- **THEN** the route becomes `/open`
- **AND** no file chooser dialog is shown before the user activates "Choose file…" there

#### Scenario: Cancel returns to the start page
- **GIVEN** the `/open` page reached through Open
- **WHEN** the user follows the SIARD Suite home link
- **THEN** the route becomes `/`, no archive is opened and no `POST /api/archive-files` was sent

#### Scenario: Open without a session
- **GIVEN** the start page whose session is no longer valid
- **WHEN** the user activates Open
- **THEN** the route becomes `/open`, which shows the warning that the window is no longer connected to SIARD Suite
- **AND** no launch token appears in the address bar or in any request URL or payload

#### Scenario: Direct visit or reload
- **GIVEN** a valid local session
- **WHEN** the user requests `/open` directly or reloads it
- **THEN** the open page is displayed
- **AND** the existing SIARD Suite header and app menu remain visible

### Requirement: Export workflow entry point

The Export workflow control on the start page SHALL navigate to the `/export` route, which works like `/open` (choose a `.siard` file or a recent file) under the title "Export SIARD archive". Opening a file there SHALL show its archive page with the export dialog already open. Reloading the archive page afterwards SHALL NOT open the dialog again.

#### Scenario: Export from the start page
- **GIVEN** the start page and a valid local session
- **WHEN** the user clicks Export, or activates it with Enter or Space
- **THEN** the route becomes `/export` with the title "Export SIARD archive" in the interface language
- **WHEN** the user chooses `sample.siard`
- **THEN** the route becomes `/archives/{archiveId}` and the export dialog is open

#### Scenario: Back home and reload
- **GIVEN** the `/export` page
- **WHEN** the user follows the SIARD Suite home link
- **THEN** the route becomes `/` and no `POST /api/archive-files` was sent
- **GIVEN** the archive page reached through `/export` with the dialog closed
- **WHEN** the user reloads the page
- **THEN** the archive page is shown without the export dialog

#### Scenario: Export without a session
- **GIVEN** the start page whose session is no longer valid
- **WHEN** the user activates Export
- **THEN** the route becomes `/export`, which shows the warning that the window is no longer connected to SIARD Suite
- **AND** no launch token appears in the address bar or in any request URL or payload
