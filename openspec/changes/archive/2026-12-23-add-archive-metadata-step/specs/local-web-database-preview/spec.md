# Spec Delta

## MODIFIED Requirements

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
