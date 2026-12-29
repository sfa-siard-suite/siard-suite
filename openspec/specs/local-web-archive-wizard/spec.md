# local-web-archive-wizard Specification

## Purpose

Gives the local web app's archive workflow the desktop app's wizard frame — a step indicator on top and a consistent bottom action bar — so the flow reads as guided steps and later archive steps can plug into the same chrome.

## Requirements

### Requirement: Wizard frame on archive pages

The `/archive`, `/archive/connection`, `/archive/preview/{previewId}`, `/archive/metadata/{previewId}` and `/archive/run/{runId}` routes SHALL render inside a shared wizard frame consisting of a step indicator at the top and a bottom action bar. Routes outside the archive workflow (`/`, `/about`, `/launch-failed`) SHALL NOT show the frame. The frame SHALL be localized in de, fr, it and en and remain usable at 360 CSS pixels width without horizontal page scrolling.

#### Scenario: Frame shown on archive steps
- **GIVEN** a valid local session
- **WHEN** the user visits `/archive`, `/archive/connection?dbms=postgresql`, the preview of a started preview, its metadata step or the page of a run
- **THEN** a step indicator is shown at the top of the page
- **AND** a bottom action bar with navigation controls is shown below the step content

#### Scenario: Frame absent outside the archive workflow
- **GIVEN** a valid local session
- **WHEN** the user visits `/` or `/about`
- **THEN** no archive step indicator and no wizard action bar is shown

#### Scenario: Narrow viewport
- **GIVEN** a valid local session and a 360 by 800 CSS-pixel viewport
- **WHEN** the user visits `/archive`, `/archive/connection?dbms=postgresql`, the preview of a started preview, its metadata step or the page of a run
- **THEN** the step indicator and the action bar remain visible and reachable
- **AND** the page scroll width is no greater than the viewport width

#### Scenario: Missing session keeps existing behaviour
- **GIVEN** the agent is running and no valid session exists
- **WHEN** the user visits `/archive`
- **THEN** the page shows the session-missing message as before
- **AND** no connection data is displayed

### Requirement: Step indicator

The step indicator SHALL list the archive workflow's implemented steps in order, each with a short title in the interface language, and SHALL mark the current step as active and earlier steps as completed. The step sequence SHALL be defined once so later archive steps can be appended without restructuring the indicator. The implemented steps are "Select connection" (`/archive`), "Connection details" (`/archive/connection`), "Preview" (`/archive/preview/{previewId}`, while loading and when ready), "Metadata" (`/archive/metadata/{previewId}`) and "Archiving" (`/archive/run/{runId}`, while running and with its result).

#### Scenario: First step active
- **GIVEN** a valid local session
- **WHEN** the user visits `/archive`
- **THEN** the indicator lists "Select connection", "Connection details", "Preview", "Metadata" and "Archiving" in that order
- **AND** "Select connection" is marked as the current step
- **AND** no step is marked as completed

#### Scenario: Second step active
- **GIVEN** a valid local session
- **WHEN** the user visits `/archive/connection?dbms=postgresql`
- **THEN** "Connection details" is marked as the current step
- **AND** "Select connection" is marked as completed

#### Scenario: Preview step active
- **GIVEN** a valid local session and a started preview
- **WHEN** the user is on its loading or preview page
- **THEN** "Preview" is marked as the current step
- **AND** "Select connection" and "Connection details" are marked as completed

#### Scenario: Metadata step active
- **GIVEN** a valid local session and a ready preview
- **WHEN** the user is on its metadata page
- **THEN** "Metadata" is marked as the current step
- **AND** "Select connection", "Connection details" and "Preview" are marked as completed

#### Scenario: Archiving step active
- **GIVEN** a valid local session and a run
- **WHEN** the user is on its page
- **THEN** "Archiving" is marked as the current step and the four steps before it as completed

#### Scenario: Titles follow the interface language
- **GIVEN** a browser whose preferred language is one of de, fr, it, en
- **WHEN** an archive wizard page loads
- **THEN** the step titles are shown in that language
- **AND** no raw translation key is displayed

#### Scenario: Indicator does not depend on session data
- **GIVEN** the agent is running and no valid session exists
- **WHEN** the user visits `/archive`
- **THEN** the step indicator still shows all five step titles in the interface language

### Requirement: Bottom action bar and navigation

Every archive wizard step except the run page, whose actions depend on the run's state, SHALL show a bottom action bar with Cancel and, where the step defines them, Back and the step's primary action. Back SHALL navigate to the previous step (`/archive/metadata/{previewId}` to `/archive/preview/{previewId}`, or to `/archive/connection` if the preview was closed, `/archive/preview/{previewId}` to `/archive/connection` with the values entered before, `/archive/connection` to `/archive`, `/archive` to `/`). The primary action SHALL keep the step's existing validation and forward behaviour; the preview step has Next once its structure is shown, the metadata step "Archive database" and, as a secondary action, "Save metadata only". Cancel SHALL open a confirmation dialog; confirming SHALL navigate to `/`, and dismissing SHALL keep the current step. The action bar SHALL be as wide as the step's content: at most 960 CSS pixels on the forms, and on a ready preview the bottom part of the structure's card, as on the archive page.

#### Scenario: Action bar follows the step's content
- **GIVEN** a 1600 by 800 CSS-pixel window
- **WHEN** the connection details or the metadata step is shown
- **THEN** the action bar is 960 CSS pixels wide and centered
- **WHEN** a ready preview is shown
- **THEN** the action bar is as wide as the card with the structure and all its buttons are visible without scrolling the page

#### Scenario: Details step action bar
- **GIVEN** a valid local session
- **WHEN** the user visits `/archive/connection?dbms=postgresql`
- **THEN** the action bar shows Back, the form's Connect action and Cancel
- **AND** no Next-style button is shown

#### Scenario: Preview step action bar
- **GIVEN** a valid local session and a started preview
- **WHEN** its loading page is shown
- **THEN** the action bar shows Back and Cancel and no primary action
- **WHEN** its preview page is shown
- **THEN** the action bar shows Back, Cancel and Next

#### Scenario: Metadata step action bar
- **GIVEN** a valid local session and a ready preview
- **WHEN** its metadata page is shown
- **THEN** the action bar shows Back, Cancel, "Save metadata only" and "Archive database", in that order

#### Scenario: Run page action bar
- **GIVEN** a valid local session and a run
- **WHEN** its page is shown while it is running
- **THEN** the action bar shows only Cancel
- **WHEN** the run has ended
- **THEN** the action bar shows the actions of its result and no Cancel

#### Scenario: Primary action keeps step validation
- **GIVEN** the details step with a required field empty
- **WHEN** the user activates the action bar's Connect action
- **THEN** inline validation messages appear on the invalid fields
- **AND** no save request and no preview request is sent

#### Scenario: Back navigates to the previous step
- **GIVEN** the user is on `/archive/connection?dbms=postgresql`
- **WHEN** the user activates Back in the action bar
- **THEN** the route becomes `/archive`
- **WHEN** the user then activates Back on `/archive`
- **THEN** the route becomes `/`

#### Scenario: Cancel asks for confirmation and leaves on confirm
- **GIVEN** the user is on `/archive`, `/archive/connection`, a preview page or a metadata page
- **WHEN** the user activates Cancel and confirms the dialog
- **THEN** the route becomes `/`

#### Scenario: Dismissed cancel keeps the step
- **GIVEN** the user is on `/archive/connection?dbms=postgresql`
- **WHEN** the user activates Cancel and dismisses the confirmation dialog
- **THEN** the route stays `/archive/connection` with its query parameters
- **AND** the entered form values are unchanged

#### Scenario: Wizard navigation needs no session
- **GIVEN** the agent is running and no valid session exists
- **WHEN** the user visits `/archive`, activates Cancel and confirms
- **THEN** the route becomes `/`

### Requirement: Wizard pages during a run

While a run is running, `/archive`, the preview and the metadata page SHALL show, instead of their content, that the database is being archived, the percentage, and "Show progress", which opens the run's page. The connection details SHALL keep their form, show the same message above it and disable Connect with the reason as its tooltip. When the run ends, the pages SHALL show their content again.

#### Scenario: Wizard opened during a run
- **GIVEN** a running run of `mydb` at 58 percent
- **WHEN** the user opens `/archive` directly, or goes back to the metadata page
- **THEN** the page says that `mydb` is being archived and shows 58 percent, and no saved connection and no metadata field
- **AND** no request for the preview's archive is sent
- **WHEN** the user activates "Show progress"
- **THEN** the run's page is shown

#### Scenario: Connection details in another window
- **GIVEN** the connection details with an entered host in a second window
- **WHEN** a run starts in the first window
- **THEN** the second window still shows the host, and Connect is disabled with a tooltip that names the running run
- **WHEN** the run ends
- **THEN** Connect is enabled and the host unchanged

#### Scenario: Window regains focus during a run
- **GIVEN** the metadata page in a second window, whose preview a run uses
- **WHEN** that window regains focus
- **THEN** it shows the message and no error

#### Scenario: Wizard during a run without a session
- **GIVEN** a running run and a window without a valid session
- **WHEN** `/archive` is shown
- **THEN** the localized missing-session message is shown and the run's database name is not
