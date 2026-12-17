# archive-metadata-search Specification

## Purpose

Lets a user find a term in an archive's metadata across all pages of the web browse views and open the page that holds it, like the desktop's "Search in metadata".

## Requirements

### Requirement: Metadata search API

`POST /api/archives/{archiveId}/metadata/search` with `{"q", "changes", "offset"}` SHALL answer 200 with `{"total", "offset", "hits"}`: `total` pages with a match, and at most 100 hits from `offset`. Each hit SHALL have the page's archive API `path` (`""` for the database), its `kind`, `name`, `parents` (names of the enclosing schema and table, view, type or routine) and the matched `fields` (field keys). `hits`, `parents` and `fields` SHALL be required in the OpenAPI description.

#### Scenario: Search finds a table by its name
- **GIVEN** `sample.siard` is opened
- **WHEN** the search is requested with `q` `tsimple`, no changes and `offset` 0
- **THEN** the response status is 200, `total` is at least 1 and `hits` contains a hit with `kind` `table`, `name` `TSIMPLE`, `parents` `["SampleSchema"]` and `fields` containing `name`

#### Scenario: Malformed request
- **GIVEN** `sample.siard` is opened
- **WHEN** the search is requested with a blank `q`, with a negative `offset`, or with a change whose `path` names no object
- **THEN** each response status is 400 with problem details and no hits

#### Scenario: Unknown archive
- **WHEN** the search is requested for an archive id that is not open
- **THEN** the response status is 404 with problem details

#### Scenario: Search without a session
- **GIVEN** `sample.siard` is opened
- **WHEN** the search is requested with `q` `tsimple` without a valid session
- **THEN** the response status is 401 and the body contains none of the names `SampleSchema` and `TSIMPLE`

### Requirement: Searched values

The search SHALL look at the values of the fields shown on the page of the database, a schema, table, view, column, type, attribute, routine or parameter, including the object's name, each value only on the page of the object it belongs to. Booleans SHALL be searched as `true` or `false`, the stored value the pages show. It SHALL NOT search grid cells, records, the group pages ("Schemas (n)", "Tables (n)", "Columns (n)", ...), the "Records (n)" page or the users, roles and privileges lists.

#### Scenario: A schema value is found once
- **GIVEN** `sample.siard` is opened
- **WHEN** the search is requested with `q` `SampleSchema`
- **THEN** exactly one hit has `kind` `schema` and `name` `SampleSchema` with `fields` containing `name`, and no hit has a group page, a "Records (n)" page or a users, roles or privileges list as its `path`

#### Scenario: Booleans match as stored
- **GIVEN** `sample.siard` is opened
- **WHEN** the search is requested with `q` `TRU`
- **THEN** the hits are the same as for `true`: 40 pages, among them every type with `fields` `instantiable` and `final`, and every nullable column and attribute with `fields` `nullable`

#### Scenario: No match
- **GIVEN** `sample.siard` is opened
- **WHEN** the search is requested with `q` `zz-no-such-value-zz`
- **THEN** the response status is 200 with `total` 0 and empty `hits`

#### Scenario: Records are not searched without a session either
- **GIVEN** `sample.siard` is opened
- **WHEN** the search is requested without a valid session
- **THEN** the response status is 401 and no record of the archive is read (the archive's count of read records is unchanged)

### Requirement: Case-insensitive matching

A value SHALL match when it contains `q`, ignoring case for all Unicode letters, not only ASCII. The matched text SHALL be taken literally: characters such as `.`, `*` or `(` have no special meaning.

#### Scenario: Non-ASCII letters match regardless of case
- **GIVEN** `sample.siard` is opened
- **WHEN** the search is requested with `q` `änderung` and a change setting the description of TSIMPLE to `ÄNDERUNG 2024`
- **THEN** a hit with `name` `TSIMPLE` has `fields` containing `description`

#### Scenario: Special characters are literal
- **GIVEN** `sample.siard` is opened
- **WHEN** the search is requested with `q` `.*`
- **THEN** the response status is 200 and every hit has a field whose value contains `.*`; with no such value, `total` is 0

#### Scenario: Matching without a session
- **WHEN** the search is requested with `q` `änderung` without a valid session
- **THEN** the response status is 401 and the body contains no `hits`

### Requirement: Draft values are searched

The search SHALL use the value of each change in `changes` instead of the saved value of that field, so the hits reflect the page as the user sees it. The search SHALL not change the archive or its `revision`.

#### Scenario: Drafted value replaces the saved one
- **GIVEN** `sample.siard` is opened and the saved description of TSIMPLE does not contain `draftonly`
- **WHEN** the search is requested with `q` `draftonly` and a change setting the description of TSIMPLE to `a draftonly text`
- **THEN** a hit with `name` `TSIMPLE` has `fields` `["description"]`, and a following `GET /api/archives/{archiveId}` returns the same `revision` as before

#### Scenario: Drafted value no longer matches
- **GIVEN** `sample.siard` is opened and the search with `q` set to its saved database name has a hit with `path` `""` and `fields` containing `dbName`
- **WHEN** the same search is requested with a change setting `dbName` (path `""`) to `renamed`
- **THEN** no hit has `path` `""` with `fields` containing `dbName`

#### Scenario: Draft without a session
- **WHEN** the search is requested with changes without a valid session
- **THEN** the response status is 401 and the archive file is unchanged

### Requirement: Hits in tree order

Hits SHALL be ordered as their pages appear in the fully expanded structure tree, and `fields` as the fields appear on the page, so the same request always answers the same hits for the same `offset`.

#### Scenario: A later offset continues the list
- **GIVEN** `sample.siard` is opened and the search with `q` `e` has `total` greater than 2
- **WHEN** it is requested with `offset` 0, then with `offset` 2
- **THEN** both answers have the same `total`, and the second answer's hits are the first answer's hits without its first two, in the same order

#### Scenario: Offset beyond the end
- **GIVEN** `sample.siard` is opened
- **WHEN** the search with `q` `tsimple` is requested with `offset` 100000
- **THEN** the response status is 200 with the same `total` as with `offset` 0 and empty `hits`

#### Scenario: Paging without a session
- **WHEN** the search is requested with `offset` 2 without a valid session
- **THEN** the response status is 401 and the body contains no `total`

### Requirement: Search metadata button and dialog

The browse views SHALL show a "Search in metadata" button at the top right of the content pane on every page. It SHALL open a dialog with a title, a short text, a search field with a Search button next to it, and an × with the accessible name "Close" at the top right. Enter in the field SHALL search; Search SHALL be disabled while the field is blank. The dialog SHALL close with the ×, Escape or a click outside, and have no bottom button row.

#### Scenario: Opening and searching
- **GIVEN** the browse views show `sample.siard`
- **WHEN** the user clicks "Search in metadata", types `tsimple` and presses Enter
- **THEN** one search request is sent with `q` `tsimple` and `offset` 0, and the dialog shows "Found on n pages" with n the response's `total`, above the hit list

#### Scenario: Narrow viewport
- **GIVEN** the browse views show `sample.siard` at 360 × 800 pixels
- **WHEN** the user opens the dialog and searches for `e`
- **THEN** the field, the Search button and the × are visible, every hit wraps within the dialog and the dialog's `scrollWidth` is at most its `clientWidth`

#### Scenario: Search error
- **GIVEN** the dialog is open
- **WHEN** the search request fails with a status other than 401
- **THEN** the dialog shows the error message of the browse views in place of the hit list and keeps the search term

#### Scenario: Search after the session is lost
- **GIVEN** the local app shows `sample.siard` and the session is no longer valid
- **WHEN** the user searches for `tsimple`
- **THEN** the search request is answered 401, the page shows the session warning and no hit, and no launch token appears in the address bar or in any request

### Requirement: Search hits

Each hit SHALL show in one entry, in bold, the page title as the page heading shows it (kind and name; `SIARD file` for the database) and the number of matched fields in parentheses, followed by their labels as the page shows them, each as a small outlined tag, and below, smaller and in the secondary text colour, the parent names joined by ` › `. Clicking a hit SHALL open its page and close the dialog. With no hits the dialog SHALL say that nothing was found.

#### Scenario: Hit for a table
- **GIVEN** the dialog shows the hits for `tsimple` on `sample.siard`
- **WHEN** the user looks at the hit for TSIMPLE
- **THEN** its first line starts with `Table TSIMPLE` followed by the number of matched fields in parentheses and a tag for each field label, including `Name`, and its second line is `SampleSchema` in the secondary text colour

#### Scenario: Hit for the database
- **GIVEN** the browse views show `sample.siard`
- **WHEN** the user searches for the archive's saved database name
- **THEN** a hit's first line starts with `SIARD file` followed by the number of matched fields in parentheses and a tag for each label, including `Name of the database`, and that hit has no second line

#### Scenario: Opening a hit
- **GIVEN** the dialog shows the hits for `tsimple`
- **WHEN** the user clicks the hit for TSIMPLE
- **THEN** the dialog is closed, the address is the TSIMPLE table page below the browse views' mount point and its heading is `Table TSIMPLE`

#### Scenario: Nothing found
- **GIVEN** the dialog is open
- **WHEN** the user searches for `zz-no-such-value-zz`
- **THEN** the dialog shows the "nothing found" text, no "Found on" line, no hit and no "Show more"

#### Scenario: Hits after the session is lost
- **GIVEN** the dialog shows hits and the session is no longer valid
- **WHEN** the user clicks a hit and the page's request is answered 401
- **THEN** the page shows the session warning and no metadata value, and no launch token appears in the address bar or in any request

### Requirement: Search total

Above the hit list the dialog SHALL show the response's `total` as "Found on n pages", in the singular "Found on 1 page", in the interface language. With no hits the line SHALL be replaced by the "nothing found" text.

#### Scenario: Total of a search
- **GIVEN** the browse views show `sample.siard`
- **WHEN** the user searches for `e` and the response's `total` is n greater than 1
- **THEN** the line above the list reads "Found on n pages" and stays the same after "Show more"

#### Scenario: One page or none
- **GIVEN** the dialog is open
- **WHEN** a search answers `total` 1, and then a search answers `total` 0
- **THEN** the line first reads "Found on 1 page", then no "Found on" line is shown and the "nothing found" text is

#### Scenario: Total after the session is lost
- **GIVEN** the dialog shows "Found on n pages" and the session is no longer valid
- **WHEN** the user searches again and the request is answered 401
- **THEN** the page shows the session warning, no "Found on" line and no hit, and no launch token appears in the address bar or in any request

### Requirement: Loading more hits

When `total` exceeds the hits shown, the list SHALL end with a "Show more" entry that requests the next 100 hits from the current number shown, sends the same `q` and `changes`, and appends them while keeping the scroll position. It SHALL disappear once all hits are shown.

#### Scenario: Loading the next hits
- **GIVEN** a search on the shown archive has `total` 150
- **WHEN** the user scrolls to the end of the list and clicks "Show more"
- **THEN** a request with `offset` 100 is sent, the list shows 150 hits, the first 100 unchanged, and no "Show more"

#### Scenario: Fewer hits than one batch
- **GIVEN** a search has `total` 3
- **WHEN** its hits are shown
- **THEN** the list shows 3 hits and no "Show more"

#### Scenario: Loading more after the session is lost
- **GIVEN** the list shows 100 of 150 hits and the session is no longer valid
- **WHEN** the user clicks "Show more" and the request is answered 401
- **THEN** the page shows the session warning and no hit, and no launch token appears in the address bar or in any request

### Requirement: Search with a draft and other windows

The dialog SHALL send the current draft of its own window with every request of a search. Changes saved from another window or tab SHALL be found only by a new search; already shown hits SHALL stay until then, also when the window regains focus.

#### Scenario: Drafted value is found in the dialog
- **GIVEN** the local app shows `sample.siard` and the description of TSIMPLE is changed to `a draftonly text` but not saved
- **WHEN** the user searches for `draftonly`
- **THEN** the dialog shows a hit `Table TSIMPLE` with `1: Description`

#### Scenario: Archive saved in another tab
- **GIVEN** the dialog shows hits for `tsimple` and another tab saves a new description of TSIMPLE containing `tsimple`
- **WHEN** the window regains focus
- **THEN** the shown hits are unchanged; a new search for `tsimple` shows `Description` among the fields of the TSIMPLE hit

#### Scenario: Different drafts and a save in another tab
- **GIVEN** tab A has changed the description of TSIMPLE to `a draftonly text` and tab B has changed the database description to `bsaved text`, both unsaved
- **WHEN** tab B saves, tab A gets the focus again and searches for `text`
- **THEN** tab A's dialog shows a hit `Table TSIMPLE` with `1: Description` and a hit for the database with `Description` among its fields, and opening the database hit shows the description `bsaved text`

#### Scenario: Archive closed in another tab
- **GIVEN** the dialog shows hits and another tab closes the archive
- **WHEN** the user clicks "Show more" or searches again and the request is answered 404
- **THEN** the views show the closed-archive message of the browse views (with the unsaved changes, if any) and no hit

#### Scenario: Focus regained without a session
- **GIVEN** the dialog shows hits and the session is no longer valid
- **WHEN** the window regains focus and the user searches again
- **THEN** the search request is answered 401, the page shows the session warning and no hit, and no launch token appears in the address bar or in any request
