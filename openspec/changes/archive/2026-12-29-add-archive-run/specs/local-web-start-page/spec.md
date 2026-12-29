# Spec Delta

## MODIFIED Requirements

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
