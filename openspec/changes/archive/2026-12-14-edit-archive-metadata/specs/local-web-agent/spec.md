# Spec Delta

## MODIFIED Requirements

### Requirement: Exit when no window is connected

In normal launch mode the agent SHALL exit once no authorized event stream has been open for the configured grace period (`siard.agent.idle-exit-grace`, default 20 seconds), and no save of an archive is running; while a save runs, the agent SHALL wait for it to end before exiting or shutting down. If no authorized event stream has opened by the time the launch token has expired plus the grace period, the agent SHALL exit as well, since no new session can be obtained.

#### Scenario: Last window closed
- **GIVEN** the packaged agent with exactly one open event stream
- **WHEN** that stream is closed
- **THEN** the agent process exits within the grace period plus 5 seconds

#### Scenario: Reload within the grace period
- **GIVEN** the only event stream closes
- **WHEN** a new authorized event stream opens before the grace period has elapsed
- **THEN** the agent is still running after twice the grace period

#### Scenario: Unauthorized connections do not keep the agent alive
- **GIVEN** the only authorized event stream closes
- **WHEN** a client repeatedly requests `GET /api/events` without a valid session during the grace period
- **THEN** each request returns 401
- **AND** the agent exits within the grace period plus 5 seconds

#### Scenario: Window closed while its stream opens
- **GIVEN** a browser window opens `GET /api/events`
- **WHEN** the connection is already closed by the time the agent starts the stream
- **THEN** the window is not counted as connected
- **AND** the agent exits within the grace period plus 5 seconds once no other window is connected

#### Scenario: No window connects after launch
- **GIVEN** the agent has started and no authorized event stream has opened
- **WHEN** the launch token lifetime plus the grace period has passed
- **THEN** the agent exits

#### Scenario: Window closed while saving
- **GIVEN** the packaged agent with one open event stream and a save of an archive that takes 60 seconds
- **WHEN** the stream is closed 5 seconds after the save started
- **THEN** the agent is still running when the save ends, and the saved file reopens with the new value
- **AND** the agent exits within the grace period plus 5 seconds after the save ended
