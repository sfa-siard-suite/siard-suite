# Spec Delta

## REMOVED Requirements

### Requirement: Passwords are never stored or transmitted
**Reason**: A database preview needs the password in the agent to open the connection (issue #228); the password is now transmitted once, but still never stored.
**Migration**: Replaced by "Passwords are never stored", which allows the password only in `POST /api/database-previews` and keeps every other guarantee.

### Requirement: Connection details page
**Reason**: Submitting the form now connects and opens the preview instead of returning to `/archive`.
**Migration**: Replaced by "Connection details page connects", which keeps every other scenario unchanged and replaces "Save and return" and "Submit without name does not save" by "Save and connect" and "Connect without name does not save".

## ADDED Requirements

### Requirement: Passwords are never stored

The connection details form SHALL offer a password field for server-based profiles. Its value SHALL be sent to the agent only in the request that starts a database preview, SHALL be held by the agent only in memory while that preview's database connection is open, and SHALL NOT be persisted, logged or included in any other request or in any API response. Saved profiles SHALL NOT contain a password field.

#### Scenario: Password only in the preview request
- **GIVEN** the details page for a new PostgreSQL connection and a network-request recorder
- **WHEN** the user enters a password and activates Connect with a connection name
- **THEN** the only recorded request payload containing the password is the `POST /api/database-previews` request
- **AND** the saved profile and all API responses contain no password

#### Scenario: Reopened profile has empty password
- **GIVEN** a saved connection used with a password entered in the form
- **WHEN** the user opens its details page again
- **THEN** the password field is empty
- **AND** no API response or page content reveals a stored password

#### Scenario: Errors and logs disclose no password
- **GIVEN** a password was entered in the details form
- **WHEN** the form is submitted with invalid fields, or a preview with that password fails, and the agent log is inspected
- **THEN** no problem-details response, no preview event and no log entry contains the password

#### Scenario: Agent's stored data holds no password
- **GIVEN** a preview was started with a password and closed
- **WHEN** the agent's application database and the temporary directory are inspected
- **THEN** no file contains the password

#### Scenario: Preview request without a session
- **GIVEN** the agent is running
- **WHEN** `POST /api/database-previews` is sent with a password but without a session cookie or with an invalid one
- **THEN** the response status is 401
- **AND** no database is contacted and no log entry contains the password

### Requirement: Connection details page connects

The `/archive/connection` route SHALL show a responsive form for the selected DBMS, prefilled with editable defaults or saved values and an empty password, under a heading naming the fixed DBMS. Its primary action Connect SHALL require a password, as the desktop app does, SHALL save the profile when a name is given, then start a database preview and open its page. Unknown identifiers SHALL show an error state. Defaults and layout SHALL match the scenarios below.

#### Scenario: New connection defaults for each DBMS
- **GIVEN** a valid local session and a new-connection choice for each supported server-based DBMS
- **WHEN** its details page loads
- **THEN** the host input value is `localhost`
- **AND** the port input value is `5432` for PostgreSQL, `3306` for MySQL, `1433` for Microsoft SQL Server, `1521` for Oracle or `50000` for DB/2
- **AND** host and port are editable values rather than placeholders
- **AND** database name, username, password, options and connection name start empty
- **AND** no field is prefilled with saved data

#### Scenario: User edits are not replaced by defaults
- **GIVEN** a new connection form where the user changed host to `db.example.org` and port to `15432`
- **WHEN** the user edits the database name
- **THEN** host remains `db.example.org` and port remains `15432`

#### Scenario: Desktop field arrangement
- **GIVEN** a valid local session and a 1280 by 800 CSS-pixel viewport
- **WHEN** the connection details page loads
- **THEN** server and compact port inputs share the upper-left half and database name occupies the upper-right half
- **AND** username appears below server and password appears below database name
- **AND** existing additional fields follow those rows, then the JDBC URL input spanning the form width
- **AND** the optional connection name is the last input, spanning the form width
- **AND** the heading identifies the selected DBMS and no DBMS input or save toggle is rendered

#### Scenario: Narrow form stacks without overflow
- **GIVEN** a valid local session and a 360 by 800 CSS-pixel viewport
- **WHEN** the connection details page loads
- **THEN** inputs stack in the order server, port, database name, username, password, existing additional fields, JDBC URL, connection name
- **AND** every input is reachable by scrolling and the page scroll width is no greater than the viewport width

#### Scenario: Saved connection prefilled
- **GIVEN** a saved PostgreSQL connection "Archive A" with host `db.example.org`, port `15432` and empty options
- **WHEN** the user opens its details page
- **THEN** host, port, database name, user and options show the saved values, including the custom port and empty options
- **AND** the password field is empty
- **AND** the heading identifies PostgreSQL and no DBMS input is rendered
- **AND** the selected DBMS cannot be changed to another DBMS

#### Scenario: Refined form preserves credential protection
- **GIVEN** a valid local session, a new connection form and a network-request recorder
- **WHEN** the user activates Connect with valid fields, a connection name and a password entered
- **THEN** no recorded save request payload contains the password
- **AND** the password input masks its value
- **AND** the saved profile and API responses contain no password

#### Scenario: Wizard steps share a content width
- **GIVEN** the archive wizard at a desktop viewport
- **WHEN** the user navigates between the picker and connection details
- **THEN** both pages use the wizard's centered content container with a maximum width of 960 CSS pixels
- **AND** their headings have the same left edge
- **AND** the container shrinks to the available width on narrow screens and DBMS choices wrap as needed
- **AND** the preview step's loading page and messages keep the 960 CSS pixel content width inside the same frame, and only a ready preview's archive browser uses the whole window width

#### Scenario: Connection details are separated from the profile name
- **GIVEN** the connection details page
- **WHEN** the form is displayed
- **THEN** a horizontal divider spans the form between the connection parameters and the optional connection name
- **AND** no fieldsets are rendered
- **AND** the existing responsive field order and optional-name saving behavior are preserved

#### Scenario: Toggle password visibility
- **GIVEN** a connection details form with a password entered and masked by default
- **WHEN** the user activates the eye button labelled in the interface language
- **THEN** the password is displayed as plain text without changing its value or submitting the form
- **WHEN** the user activates the button again
- **THEN** the password is masked again
- **AND** toggling visibility never sends the password in a request

#### Scenario: Validation blocks submit
- **GIVEN** the details page for a new connection
- **WHEN** the user activates Connect with a required field empty or a port that is not a number between 1 and 65535
- **THEN** inline validation messages appear on the invalid fields
- **AND** no save request and no preview request is sent

#### Scenario: Connect requires a password
- **GIVEN** the details page for a new PostgreSQL connection with host, port, database name and user filled in
- **WHEN** the user activates Connect with an empty password
- **THEN** the password field shows the localized required message
- **AND** no save request and no preview request is sent

#### Scenario: Save and connect
- **GIVEN** the details page for a new connection with all fields valid and the name "Archive B" entered
- **WHEN** the user activates Connect
- **THEN** a `POST /api/connections` request is sent with the entered fields and name
- **AND** after it succeeds a `POST /api/database-previews` request is sent and the route becomes `/archive/preview/{previewId}`
- **AND** the new profile is listed when the user later returns to `/archive`

#### Scenario: Save an opened saved connection
- **GIVEN** the details page for the saved connection "Archive A"
- **WHEN** the user activates Connect, with or without changes
- **THEN** a `PUT /api/connections/{id}` request is sent for that profile and no `POST /api/connections` request
- **AND** the route becomes `/archive/preview/{previewId}`

#### Scenario: Taken name shown on the name field
- **GIVEN** the details page with a name that another saved connection already uses
- **WHEN** the user activates Connect and the save is rejected with 409
- **THEN** the name field shows that the name is already taken and the route stays on the page
- **AND** no preview request is sent
- **AND** the message is cleared on the next submit

#### Scenario: Connect without name does not save
- **GIVEN** the details page for a new connection with valid fields and an empty name field
- **WHEN** the user activates Connect
- **THEN** no `POST /api/connections` request is sent
- **AND** a `POST /api/database-previews` request is sent and the route becomes `/archive/preview/{previewId}`

#### Scenario: Values kept on return from the preview
- **GIVEN** the user activated Connect with host `db.example.org`, a password and the name "Archive C"
- **WHEN** the user activates Back on the preview step
- **THEN** the details page shows host `db.example.org` and the name "Archive C"
- **AND** the password field is empty

#### Scenario: Preview start fails
- **GIVEN** the details page with valid fields
- **WHEN** the user activates Connect and `POST /api/database-previews` is answered with an error other than 401
- **THEN** a localized error message is shown on the page and the route stays on the page with the entered values

#### Scenario: Unknown identifier
- **GIVEN** a valid local session
- **WHEN** the user visits `/archive/connection` with an unknown DBMS or connection identifier
- **THEN** the page shows a localized error state and offers a way back to `/archive`

#### Scenario: Details API failure shows an error state
- **GIVEN** the catalog or connections API responds with an error
- **WHEN** the details page loads
- **THEN** the page shows a localized error message instead of a broken form

#### Scenario: Details without a session
- **GIVEN** the agent rejects the API requests with 401 because the session is missing or invalid
- **WHEN** the user visits `/archive/connection?connection=<id>` or `?dbms=postgresql`
- **THEN** the localized missing-session message is shown instead of the form
- **AND** no saved connection values are displayed and no save request is sent
