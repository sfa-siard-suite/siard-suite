# Spec Delta

## MODIFIED Requirements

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
- **AND** the existing SIARD Suite header and Info navigation remain visible
