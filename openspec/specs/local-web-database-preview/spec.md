# local-web-database-preview Specification

## Purpose

Lets the user of the local web app connect to a database from the archive wizard and preview its structure (schemas, tables, views and columns) before archiving, with progress, cancel and understandable connection errors, without the password ever being stored.

## Requirements

### Requirement: Start a database preview

`POST /api/database-previews` SHALL accept a server-based DBMS identifier, the connection fields of the details form and a non-empty password, start loading the database's structure in the background and answer `202` with a `previewId` of at least 22 URL-safe characters. The request SHALL be answered before the database is contacted. At most one preview SHALL exist per agent: starting one SHALL close the earlier preview as `DELETE` would.

#### Scenario: Preview starts
- **GIVEN** a valid local session and a reachable PostgreSQL database
- **WHEN** `POST /api/database-previews` is sent with `dbmsId` `postgresql`, host, port, database name, user and the correct password
- **THEN** the response status is 202 with a JSON body holding a `previewId` of at least 22 URL-safe characters
- **AND** the response body contains no password

#### Scenario: A new preview replaces the earlier one
- **GIVEN** a preview that is ready with archive id `A`
- **WHEN** a second `POST /api/database-previews` is answered 202
- **THEN** `GET /api/archives/A` answers 404
- **AND** the earlier preview's database connection is closed

#### Scenario: Malformed request
- **GIVEN** a valid local session
- **WHEN** `POST /api/database-previews` is sent with an unknown `dbmsId`, a missing required field, an empty or missing password or a port that is not a number between 1 and 65535
- **THEN** the response status is 400 with content type `application/problem+json`
- **AND** no database is contacted

#### Scenario: Start requires a session
- **GIVEN** the agent is running
- **WHEN** `POST /api/database-previews` is sent without a session cookie or with an invalid one
- **THEN** the response status is 401 with content type `application/problem+json`
- **AND** no database is contacted

### Requirement: Preview progress and outcome stream

`GET /api/database-previews/{previewId}/events` SHALL answer with `text/event-stream`. Its first event SHALL carry the preview's current state, followed by each change: `loading` with a `percent` from 0 to 100 (repeatable), then exactly one of `ready` with the `archiveId`, `failed` with a `problem`, or `cancelled`. After that final event the agent SHALL end the stream. Closing the stream SHALL NOT cancel the preview.

#### Scenario: Progress until ready
- **GIVEN** a started preview of a reachable PostgreSQL database
- **WHEN** the client opens its event stream
- **THEN** it receives zero or more `loading` events with non-decreasing `percent` between 0 and 100
- **AND** then one `ready` event with an `archiveId`, after which the stream ends

#### Scenario: Late subscriber gets the final state
- **GIVEN** a preview that is already ready
- **WHEN** the client opens its event stream
- **THEN** the first event is `ready` with the same `archiveId`, and the stream ends

#### Scenario: Closing the stream keeps loading
- **GIVEN** a preview that is loading
- **WHEN** the client closes its event stream and opens it again
- **THEN** the new stream's first event is the preview's current state, not `cancelled`

#### Scenario: Unknown preview
- **GIVEN** a valid local session
- **WHEN** the event stream of an unknown or closed `previewId` is requested
- **THEN** the response status is 404 with content type `application/problem+json`

#### Scenario: Stream requires a session
- **GIVEN** a started preview
- **WHEN** its event stream is requested without a session cookie or with an invalid one
- **THEN** the response status is 401 with content type `application/problem+json`
- **AND** no preview state is sent

### Requirement: Connection failures are classified

When the preview cannot connect, its `failed` event SHALL carry one problem: `wrong-credentials` when the database rejects the user or password, `unknown-host` when the host name cannot be resolved, `unreachable` when no database answers at the host and port, or `other` for any other failure. No event, response or log entry SHALL contain the password.

#### Scenario: Wrong password
- **GIVEN** a reachable PostgreSQL database
- **WHEN** a preview is started with a wrong password
- **THEN** its event stream ends with `failed` and problem `wrong-credentials`

#### Scenario: Unknown host
- **GIVEN** a valid local session
- **WHEN** a preview is started with host `no-such-host.invalid`
- **THEN** its event stream ends with `failed` and problem `unknown-host`

#### Scenario: Nothing listens on the port
- **GIVEN** a port on `localhost` where no server listens
- **WHEN** a preview is started with that host and port
- **THEN** its event stream ends with `failed` and problem `unreachable`

#### Scenario: Password never leaks on failure
- **GIVEN** a log capture and a preview started with the password `S3cret-preview!` that is rejected
- **WHEN** the preview fails
- **THEN** neither the `failed` event nor any log entry contains `S3cret-preview!`

#### Scenario: Failure not disclosed without a session
- **GIVEN** a preview that ended with `failed`
- **WHEN** its event stream is requested without a session cookie or with an invalid one
- **THEN** the response status is 401 with content type `application/problem+json`
- **AND** the response body contains no `problem` value

### Requirement: Cancel and close a preview

`DELETE /api/database-previews/{previewId}` SHALL answer `204`. While loading, it SHALL stop the load and the event stream SHALL end with `cancelled`. When ready, it SHALL close the preview's archive. In both cases the agent SHALL close the database connection and delete the temporary archive file. Deleting again SHALL answer `404`.

#### Scenario: Cancel while loading
- **GIVEN** a preview that is loading
- **WHEN** `DELETE /api/database-previews/{previewId}` is sent
- **THEN** the response status is 204
- **AND** the event stream ends with `cancelled` and no `ready` event follows

#### Scenario: Close a ready preview
- **GIVEN** a preview that is ready with archive id `A`
- **WHEN** `DELETE /api/database-previews/{previewId}` is sent
- **THEN** the response status is 204
- **AND** `GET /api/archives/A` answers 404 and the temporary archive file no longer exists

#### Scenario: Delete twice
- **GIVEN** a preview that was deleted
- **WHEN** `DELETE /api/database-previews/{previewId}` is sent again
- **THEN** the response status is 404 with content type `application/problem+json`

#### Scenario: Delete requires a session
- **GIVEN** a preview that is ready
- **WHEN** `DELETE /api/database-previews/{previewId}` is sent without a session cookie or with an invalid one
- **THEN** the response status is 401
- **AND** the preview stays ready and its archive stays readable

### Requirement: Preview archive holds the structure only

A ready preview's `archiveId` SHALL be browsable through the `/api/archives/{archiveId}` endpoints of the archive-browsing capability. It SHALL contain the database's schemas, tables, views and their columns as the database reports them, and no table data. The agent SHALL keep the preview's database connection open until the preview is closed, and SHALL close it and delete the temporary file when the archive is closed, reaches its idle timeout or the agent shuts down.

#### Scenario: Structure is browsable
- **GIVEN** a PostgreSQL database with schema `public` holding table `customer` with columns `id` and `name`
- **WHEN** a preview of it becomes ready and the schema is requested through `/api/archives/{archiveId}`
- **THEN** the schema `public` lists table `customer` with 2 columns
- **AND** the table's columns are `id` and `name`

#### Scenario: Idle preview is released
- **GIVEN** a ready preview that is not addressed for longer than the archive idle timeout
- **WHEN** the registry evicts it
- **THEN** its database connection is closed and its temporary archive file no longer exists

#### Scenario: Preview archive requires a session
- **GIVEN** a ready preview with archive id `A`
- **WHEN** `GET /api/archives/A` is requested without a session cookie or with an invalid one
- **THEN** the response status is 401 and no metadata is returned

### Requirement: Loading page

After Connect, the wizard SHALL show a loading page with the "Preview" step active, a progress bar fed by the event stream and Back and Cancel in the action bar. On `ready` it SHALL open the preview page. On `failed` it SHALL show the localized message for the problem and offer Back. Back and confirmed Cancel SHALL send `DELETE` for the preview. Back SHALL return to the details page with the values entered before and an empty password.

#### Scenario: Progress then preview
- **GIVEN** a started preview whose stream sends `loading` 40 and then `ready`
- **WHEN** the loading page is shown
- **THEN** the progress bar shows 40 percent
- **AND** then the page shows the structure tree of that `archiveId` (the preview page)

#### Scenario: Failure message and back
- **GIVEN** a preview whose stream ends with `failed` and problem `wrong-credentials`
- **WHEN** the loading page receives it
- **THEN** a localized message says the user name or password was rejected
- **WHEN** the user activates Back
- **THEN** the details page shows the host, port, database name, user and connection name entered before and an empty password

#### Scenario: Back cancels the load
- **GIVEN** the loading page of a preview that is loading
- **WHEN** the user activates Back
- **THEN** a `DELETE /api/database-previews/{previewId}` request is sent
- **AND** the route becomes `/archive/connection` with the values entered before

#### Scenario: Narrow loading page
- **GIVEN** a 360 by 800 CSS-pixel viewport
- **WHEN** the loading page is shown
- **THEN** the progress bar, Back and Cancel are visible and the page scroll width is no greater than the viewport width

#### Scenario: Loading page without a session
- **GIVEN** the agent answers the preview's event stream with 401
- **WHEN** the loading page is shown
- **THEN** the localized missing-session message is shown and no progress or structure is displayed
- **AND** no launch token appears in the address bar or in any request

### Requirement: Preview page

The preview page SHALL show the shared archive browse views of the preview's `archiveId` in structure-only mode, inside the wizard frame with the "Preview" step active and Back, Cancel and the primary action Next in the action bar. Next SHALL open the metadata step of the same preview without closing the preview. Back SHALL send `DELETE` for the preview and return to the details page with the values entered before and an empty password. Confirmed Cancel SHALL send `DELETE` and navigate to `/`.

#### Scenario: Browse the structure
- **GIVEN** a ready preview of a database with schema `public` and table `customer`
- **WHEN** the preview page is shown and the user selects `customer` in the structure tree
- **THEN** the table's columns are listed
- **AND** no row count and no data grid are shown

#### Scenario: Next opens the metadata step
- **GIVEN** the preview page of preview `P`
- **WHEN** the user activates Next
- **THEN** the route becomes `/archive/metadata/P`
- **AND** no `DELETE` request is sent and the preview's archive stays readable

#### Scenario: No way forward yet
- **GIVEN** a preview that is loading, has failed or is no longer available
- **WHEN** its page is displayed
- **THEN** the action bar shows Back and Cancel and no Next

#### Scenario: Cancel closes the preview
- **GIVEN** the preview page
- **WHEN** the user activates Cancel and confirms
- **THEN** a `DELETE /api/database-previews/{previewId}` request is sent and the route becomes `/`

#### Scenario: Closed preview
- **GIVEN** the preview page of an archive that was closed (idle timeout or a newer preview)
- **WHEN** the browse views request the archive and get 404
- **THEN** a localized message says the connection to the database was closed and offers Back to the details page

#### Scenario: Preview page without a session
- **GIVEN** the agent answers the archive requests with 401
- **WHEN** the preview page is shown
- **THEN** the localized missing-session message is shown and no structure is displayed
- **AND** no launch token appears in the address bar or in any request

### Requirement: A running archive run keeps its preview

While an archive run uses a preview, starting another preview and deleting that preview SHALL each be answered 409 with the type `urn:siard-suite:archive-run-running`, and neither SHALL affect the run, the preview or its connection. After the run has ended, both SHALL work as before.

#### Scenario: New preview during a run
- **GIVEN** a running run that uses preview `P`
- **WHEN** `POST /api/database-previews` is sent
- **THEN** the response status is 409 with the type `urn:siard-suite:archive-run-running`, no database is contacted and the run goes on

#### Scenario: Preview deleted during a run
- **GIVEN** a running run that uses preview `P`
- **WHEN** `DELETE /api/database-previews/P` is sent
- **THEN** the response status is 409 and the run goes on

#### Scenario: New preview after a failed run
- **GIVEN** a failed run whose preview `P` is still open
- **WHEN** `POST /api/database-previews` is sent
- **THEN** the response status is 202 and the connection of `P` is closed

#### Scenario: Refusal shown on the connection details
- **GIVEN** the connection details, and a run started in another window a moment ago
- **WHEN** the user activates Connect and the start of the preview is answered 409
- **THEN** the page says that a database is being archived and keeps the entered values

#### Scenario: New preview during a run without a session
- **GIVEN** a running run
- **WHEN** `POST /api/database-previews` is sent without a valid session
- **THEN** the response status is 401 and does not say that a run is running
