# Spec Delta

## MODIFIED Requirements

### Requirement: Presentation-only workflow controls

The Upload workflow control SHALL be an accessible, named button with no workflow action. Activating it SHALL NOT navigate, open dialogs or file pickers, download files, or issue workflow API requests. Existing Info navigation and agent lifecycle behavior SHALL remain unchanged.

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
- **WHEN** the user follows Info
- **THEN** the existing About page is displayed at `/about`
- **AND** the agent connection remains active while that application page is open

## ADDED Requirements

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
