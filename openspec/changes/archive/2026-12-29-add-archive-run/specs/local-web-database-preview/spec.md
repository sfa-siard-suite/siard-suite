# Spec Delta

## ADDED Requirements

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
