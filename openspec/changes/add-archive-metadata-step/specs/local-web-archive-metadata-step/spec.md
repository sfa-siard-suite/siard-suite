# Spec Delta

## Purpose

Lets the user of the local web app describe the database, set the archiving options and choose the target file before the database is archived, as the desktop app's metadata page does.

## ADDED Requirements
#### Scenario: Entered values are not overwritten by a reload
- **GIVEN** the metadata page with `City archive` entered as data owner
- **WHEN** the window regains focus and the archive is requested again
- **THEN** the data owner still shows `City archive`

#### Scenario: Narrow metadata page
- **GIVEN** a 360 by 800 CSS-pixel viewport
- **WHEN** the metadata page is shown
- **THEN** the fields are stacked in one column and the page scroll width is no greater than the viewport width
### Requirement: Mandatory fields

Data owner and time of origin SHALL be marked as mandatory; a value of only spaces SHALL count as empty. While either is empty, "Archive database" and "Save metadata only" SHALL be disabled, and hovering or keyboard-focusing either SHALL show the tooltip "Fill in all mandatory fields." in the interface language. A mandatory field that the user leaves empty SHALL show "Mandatory field".
#### Scenario: Mandatory field left empty
- **GIVEN** the metadata page with an empty data owner
- **WHEN** the user focuses the data owner, enters only spaces and moves to the next field
- **THEN** the data owner shows "Mandatory field"
- **AND** activating "Archive database" or "Save metadata only" opens no file chooser
