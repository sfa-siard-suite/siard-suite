# Spec Delta

## MODIFIED Requirements

### Requirement: Bounded search in a table

`GET .../tables/{t}/search?q=&matchCase=&afterRow=&untilRow=` SHALL find the next row after `afterRow` (default -1) and before `untilRow` (default: the table's number of rows) with a text cell containing `q`, scanning at most 20000 rows or 5 seconds per request, and return `found`, `row`, `columns` (every matching column of that row, ascending; always present, empty when nothing was found) and `complete`. When the scan stops without a match before the end, `found` is false, `complete` is false and `nextRow` tells where to continue. Reaching `untilRow` or the table's end answers `complete` true. Search SHALL compare the displayed text of each cell: the first 4096 characters of every textual and numeric cell, including CLOB, NCLOB and XML cells; text beyond 4096 characters and binary cells are not searched.

#### Scenario: Match found
- **GIVEN** the table `customer` (599 rows) of `sfdbsakila.siard` is open, where `WILSON` occurs only in row 7 (`last_name`, column 3, and `email`, column 4)
- **WHEN** `q=WILSON` is searched with `afterRow=-1`
- **THEN** `found` is true, `row` is 7 and `columns` is `[3, 4]`

#### Scenario: Continue after a match and reach the end
- **GIVEN** the previous search for `WILSON` in `customer` found row 7
- **WHEN** the search is repeated with `afterRow=7`
- **THEN** `found` is false, `complete` is true and `columns` is `[]`

#### Scenario: Search ends before the end row
- **GIVEN** the table `customer` of `sfdbsakila.siard` is open, where `WILSON` occurs only in row 7
- **WHEN** `q=WILSON` is searched with `afterRow=-1`, once with `untilRow=7` and once with `untilRow=8`
- **THEN** the first returns `found` false and `complete` true
- **AND** the second returns `found` true and `row` 7

#### Scenario: Scan budget is exhausted
- **GIVEN** the table `payment` (16049 rows) and the search value `zzz`, which occurs nowhere, with the row budget configured to 5000 rows and the time budget high enough not to trigger
- **WHEN** the search is requested with `afterRow=-1`
- **THEN** `found` is false, `complete` is false and `nextRow` is 5000
- **AND** repeating with `afterRow=4999` continues at row 5000

#### Scenario: Invalid search input
- **GIVEN** an open table
- **WHEN** search is requested with an empty `q`, with a `q` of 201 characters, with `afterRow=-2` and with `untilRow=-1`
- **THEN** each response status is 400 with content type `application/problem+json`

#### Scenario: Empty range
- **GIVEN** the table `customer` of `sfdbsakila.siard` is open
- **WHEN** `q=WILSON` is searched with `afterRow=7` and `untilRow=8`
- **THEN** the response status is 200, `found` is false and `complete` is true

#### Scenario: Search covers only the displayed text
- **GIVEN** the crafted archive with a text cell of 100000 characters (see "Large text is truncated"), containing the value `alpha42` within its first 4096 characters and `omega42` only at position 50000
- **WHEN** `q=alpha42` and `q=omega42` are searched with `afterRow=-1`
- **THEN** the first returns `found` true with the row of that cell and `columns` holding only its column
- **AND** the second returns `found` false and `complete` true

#### Scenario: Search honours case option
- **GIVEN** the table `customer` of `sfdbsakila.siard`, where `smith` occurs only in upper case (`SMITH` in row 0)
- **WHEN** `q=smith` is searched with `afterRow=-1` once with `matchCase=true` and once with `matchCase=false`
- **THEN** the first returns `found` false and the second returns `found` true

#### Scenario: Search does not disturb paging
- **GIVEN** the table `payment` is open, its pages were requested in order up to offset 1900 (limit 100), and the row budget is configured to 5000 rows
- **WHEN** `q=zzz` is searched with `afterRow=-1`, the search is continued with `afterRow=4999`, and then the page at offset 2000 is requested
- **THEN** the two search requests together read at most 10000 records from the archive file
- **AND** the page request reads at most 100 records

#### Scenario: Search needs a session
- **GIVEN** `sfdbsakila.siard` registered in a scope and a request without a valid session (no scope)
- **WHEN** `q=WILSON` is searched in `customer`
- **THEN** the response status is 401 with problem details
- **AND** the body contains no `found`, `row` or `columns`

### Requirement: Shared browse views

The shared frontend package SHALL provide archive browse views that, given an `archiveId`, show the archive's structure as a tree of schemas, tables and views, a table's records in a grid paged on the server (100 rows per page), a search with Next and Previous that shows each match (see "Table search shows the match"), and a download action for large-object cells. All texts SHALL exist in German, French, Italian and English.

#### Scenario: Browse a table
- **GIVEN** an app mounts the browse views for `sample.siard` with a mocked API of its fixture data
- **WHEN** the user expands `TSIMPLE` in the tree and selects its `Records (4)`
- **THEN** the grid shows 4 rows and the column headers of `TSIMPLE`
- **AND** the number of records `4` is shown

#### Scenario: Paging requests only the needed page
- **GIVEN** the records of a table of 16049 rows are shown
- **WHEN** the user goes to the third page
- **THEN** exactly one rows request with `offset=200&limit=100` is made
- **AND** the grid shows rows 200 to 299

#### Scenario: Search jumps to the match
- **GIVEN** a table's records are shown and the API reports a match in row 750, column 1
- **WHEN** the user searches and chooses "Next"
- **THEN** the page containing row 750 is shown, row 750 is highlighted and its cell in column 1 is marked
- **AND** when the API answers `found: false, complete: false` the view continues the search from `nextRow` until it finds a match or the search ends

#### Scenario: Archive no longer open
- **GIVEN** a table's records are shown
- **WHEN** a request is answered 404
- **THEN** the views show a message that the archive is not or no longer open and must be opened again
- **AND** no stale rows remain visible

#### Scenario: Session lost
- **GIVEN** a table's records are shown
- **WHEN** a request is answered 401
- **THEN** the views report it to the host app through a callback and show no row data

#### Scenario: LOB cell offers a download
- **GIVEN** the records of a table are shown whose row 0 has a large-object cell of 2048 bytes in column 1
- **WHEN** the grid shows that cell
- **THEN** the cell shows the size and a download link to `/api/archives/{archiveId}/schemas/0/tables/0/rows/0/columns/1/content`

#### Scenario: View shows its query and columns
- **GIVEN** an archive with the view `VIEW1`
- **WHEN** the user selects `VIEW1`
- **THEN** the view's query and the name and type of each of its columns are shown

#### Scenario: Language
- **GIVEN** the interface language is German
- **WHEN** the browse views are shown
- **THEN** their labels are German and none shows a raw translation key

#### Scenario: Switch between tables and views
- **GIVEN** the browse views show a table, a view or a page of rows below the mount point
- **WHEN** the user selects another table or view in the structure tree, repeatedly
- **THEN** each selection shows that table or view
- **AND** every link of the tree points to the same address below the mount point (e.g. `/archives/{archiveId}/schemas/0/tables/1`), wherever the views are

## ADDED Requirements

### Requirement: Table search shows the match

When the table search finds a match, the records page SHALL show the page that contains its row, highlight the row without selecting it in the grid (so that copying is not affected, see "Copying a cell's text"), mark the matching cell and, once that page's rows are shown, scroll the grid so that the marked cell is visible, vertically and horizontally. Where the grid is narrower than the cell, the cell's left edge is shown.

#### Scenario: Match far down and to the right is scrolled into view
- **GIVEN** the local app shows the records of `customer` of `sfdbsakila.siard` in a window 360 px wide and 640 px high, where `DELVALLE` occurs only in row 597 (`last_name`, column 3, and `email`, column 4)
- **WHEN** the user searches `DELVALLE` and chooses "Next"
- **THEN** the grid shows page 6 and the cell of row 597, column 3 is marked, its whole height lies inside the grid's visible area below the column headers, and its left edge is in view (the grid is narrower than the column there)

#### Scenario: Match on the page already shown
- **GIVEN** the records of `customer` are shown on page 1 and the grid is scrolled to its top
- **WHEN** the user searches `WILSON` (row 7, columns 3 and 4) and chooses "Next"
- **THEN** no rows request is made for another page, and the cell of row 7, column 3 is marked and scrolled into view as in the scenario above

#### Scenario: Search answered 401
- **GIVEN** a table's records are shown
- **WHEN** the user searches and the search request is answered 401
- **THEN** the views report it to the host app through the callback, show no row data and mark no cell
- **AND** no launch token appears in the address bar or in any request

### Requirement: Copying a cell's text

The records grid SHALL copy the focused cell's text to the clipboard when the user presses Ctrl+C (Cmd+C on macOS), as the cell shows it: a shortened text with its "…", a large-object cell as its size text, an empty cell as nothing, without quotes. A shown search match SHALL NOT change what is copied. Text the user selected with the mouse is copied as selected.

#### Scenario: Copy a text cell
- **GIVEN** a table's records are shown and the cell of row 2, column 1 holds `r2`
- **WHEN** the user clicks that cell and presses Ctrl+C
- **THEN** the clipboard holds exactly `r2`

#### Scenario: Copy while a match is shown
- **GIVEN** the search has marked the cell of row 7, column 3
- **WHEN** the user clicks the cell of row 8, column 1 and presses Ctrl+C
- **THEN** the clipboard holds the text of that cell only, not the match row

#### Scenario: Copy a shortened text and a large object
- **GIVEN** a cell holds a text shortened to 4096 characters and another cell a large object of 2048 bytes
- **WHEN** the user copies each of them with Ctrl+C
- **THEN** the clipboard holds the 4096 characters followed by "…", and then `2048 bytes`

#### Scenario: Copy text selected with the mouse
- **GIVEN** the user has selected part of a cell's text with the mouse
- **WHEN** the user presses Ctrl+C
- **THEN** the clipboard holds the selected text, as the browser copies it

#### Scenario: Nothing to copy without a session
- **GIVEN** a table's records page is opened
- **WHEN** the rows request is answered 401
- **THEN** the views report it to the host app through the callback and show no row data, so no cell can be copied
- **AND** no launch token appears in the address bar or in any request

### Requirement: Next steps through every matching cell

"Next" SHALL go to the next matching cell: first the further matching columns of the current match's row, left to right, without a request, then the first matching column of the next row with a match. The view starts a search only when it has no known next match.

#### Scenario: Two matches in one row
- **GIVEN** a table's records are shown and the API answers a match in row 7 with `columns` `[3, 4]`
- **WHEN** the user chooses "Next" twice
- **THEN** the first marks the cell of row 7, column 3 and the second the cell of row 7, column 4
- **AND** exactly one search request was made

#### Scenario: Leaving the row
- **GIVEN** the cell of row 7, column 4 is marked, the last matching column of that row
- **WHEN** the user chooses "Next"
- **THEN** one search request with `afterRow=7` is made

#### Scenario: Next answered 401
- **GIVEN** the cell of row 7, column 4 is marked
- **WHEN** the user chooses "Next" and the search request is answered 401
- **THEN** the views report it to the host app through the callback and show no row data
- **AND** no launch token appears in the address bar or in any request

### Requirement: Previous revisits matches found with Next

"Previous" SHALL go back to the matching cell visited before the current one with Next, without a request; Shift+Enter in the search field does the same. The view remembers at most 1000 visited cells and drops the oldest first. "Next" after "Previous" moves forward through the remembered cells before it searches. Previous never searches rows above the current match.

#### Scenario: Back and forward without requests
- **GIVEN** Next has visited row 7 columns 3 and 4 and then row 12 column 1
- **WHEN** the user chooses "Previous" twice, presses Shift+Enter in the search field once more, and then chooses "Next" twice
- **THEN** the marked cells are, in order, row 7 column 4, row 7 column 3, row 7 column 3 (nothing further back), row 7 column 4 and row 12 column 1
- **AND** no search request was made after the one that found row 12

#### Scenario: Previous after paging away
- **GIVEN** Next has visited row 300 and then row 750 of `payment`, and the user has gone to page 3
- **WHEN** the user chooses "Previous"
- **THEN** the page containing row 300 is shown and its matching cell is marked
- **AND** no search request is made

#### Scenario: Nothing to go back to
- **GIVEN** a table's records are shown and no match was visited yet, or the oldest remembered match is marked
- **WHEN** the user points at or focuses "Previous"
- **THEN** "Previous" is disabled and its tooltip reads "No earlier match to go back to. Previous only revisits matches found with Next."
- **AND** choosing it or pressing Shift+Enter changes nothing and makes no request

#### Scenario: Previous enabled
- **GIVEN** Next has visited two matches
- **WHEN** the user points at or focuses "Previous"
- **THEN** its tooltip reads "Back to the previous match found with Next"

#### Scenario: Previous during a running search
- **GIVEN** Next has visited row 7 and row 12, and a search after row 12 is running with its progress line shown
- **WHEN** the user chooses "Previous"
- **THEN** the search ends without a further request, the cell of row 7 is marked and the status line shows its match text ("Match in row 8, column …")

#### Scenario: At most 1000 remembered matches
- **GIVEN** Next has visited 1001 matching cells, one per row, in rows 0 to 1000
- **WHEN** the user chooses "Previous" 1000 times
- **THEN** the cell of row 1 is marked and "Previous" is disabled

#### Scenario: Previous after a lost session
- **GIVEN** Next has visited two matches and a later request was answered 401
- **WHEN** the views show the session state
- **THEN** no row data, no marked cell and no "Previous" history are shown
- **AND** no launch token appears in the address bar or in any request

### Requirement: Table search shows its progress and can be stopped

While a search has not ended after 0.5 seconds, a status line below the search field SHALL show "Searching from row {first} ... now at row {current} of {total}" with a "Stop" button. Stop ends the search and shows "Stopped at row {current}: no match from row {first}." with "Continue" and a close button (x). Row numbers count from 1, in the interface language's format; {current} is never before the search's start. The empty line keeps its height, so the grid does not move.

#### Scenario: Progress and stop
- **GIVEN** the records of `payment` (16049 rows) are shown, the current match is in row 749, and the API answers each search request after 0.4 seconds with `found: false, complete: false` and a `nextRow` 5000 further on
- **WHEN** the user chooses "Next" and, once the line reads "Searching from row 751 ... now at row 10,750 of 16,049", chooses "Stop"
- **THEN** the line reads "Stopped at row 10,750: no match from row 751." with "Continue" and a close button whose tooltip is "Don't continue this search"
- **AND** no further search request is made and "Next" is enabled

#### Scenario: Stop before the first answer
- **GIVEN** the records of `payment` are shown on page 6 (rows 501 to 600) and the API answers each search request after 2 seconds
- **WHEN** the user searches, and chooses "Stop" once the line reads "Searching from row 501 ... now at row 501 of 16,049"
- **THEN** the line and the live region read "Stopped at row 501, before any rows were searched."
- **AND** when the search had instead reached the end of the table and continued from the beginning, the line reads "Stopped at row 1: no match from row 501."

#### Scenario: The grid stays in place
- **GIVEN** the local app shows the records of `customer` of `sfdbsakila.siard` in a window 1280 px wide and 800 px high, with an empty status line
- **WHEN** the user searches a value that occurs nowhere and the line reads "No match in the table."
- **THEN** the top of the grid is where it was before the search

#### Scenario: Continue and Next resume where the search stopped
- **GIVEN** the search above was stopped at row 10,750 and the grid still shows the page of row 749
- **WHEN** the user chooses "Continue", or instead chooses "Next"
- **THEN** in both cases the next search request has `afterRow=10749`

#### Scenario: Paging keeps the stopped search
- **GIVEN** the search above was stopped at row 10,750
- **WHEN** the user goes to page 3 and then chooses "Continue"
- **THEN** the next search request has `afterRow=10749` and "Previous" still goes back to row 749

#### Scenario: Next from another page drops the stopped search
- **GIVEN** the search above was stopped at row 10,750
- **WHEN** the user goes to page 3 and chooses "Next"
- **THEN** the next search request has `afterRow=199`, the stopped line is gone and "Previous" is disabled

#### Scenario: Close the stopped line
- **GIVEN** the search above was stopped
- **WHEN** the user chooses the close button
- **THEN** the status line shows the current match's text again, without "Continue", and the marked cell and "Previous" are unchanged

#### Scenario: Quick search shows no progress
- **GIVEN** the API answers a search request after 0.1 seconds with a match
- **WHEN** the user chooses "Next"
- **THEN** no "Searching" line is shown at any time

#### Scenario: Archive closed in another tab during a search
- **GIVEN** a search is running
- **WHEN** the archive is closed in another tab and the next search request is answered 404
- **THEN** the views show the message that the archive is not or no longer open, the status line is gone and no rows remain visible

#### Scenario: Window regains focus
- **GIVEN** a match is marked and a stopped search is shown
- **WHEN** the window regains focus and the records are reloaded
- **THEN** the marked cell, the stopped line and "Previous" are unchanged

#### Scenario: Search stopped by a lost session
- **GIVEN** a search is running
- **WHEN** the next search request is answered 401
- **THEN** the views report it to the host app through the callback, show no row data and no status line
- **AND** no launch token appears in the address bar or in any request

### Requirement: Table search continues from the beginning

When a search reaches the end of the table, it SHALL continue from row 1 without asking, showing "Continued from the beginning ... now at row {current} of {total}", and end where it started: with the match it finds, then showing "Match in row {row}, column {name}, found after continuing from the beginning", or with "No other match in the table." ("No match in the table." when it did not start after a match).

#### Scenario: Match before the starting point
- **GIVEN** the current match is in row 749 of `payment`, and the API answers a search after row 749 with `found: false, complete: true` and one from row 0 with a match in row 20
- **WHEN** the user chooses "Next"
- **THEN** the second search request has `afterRow=-1` and `untilRow=749`, row 20 is marked, and the line and the live region read "Match in row 21, column customer_id, found after continuing from the beginning", also when the search from row 0 answered within 0.5 seconds

#### Scenario: No other match
- **GIVEN** the current match is the only one, in row 749, column 1
- **WHEN** the user chooses "Next"
- **THEN** after the search from row 0 with `untilRow=749` answers `complete: true`, the line reads "No other match in the table." and no further request is made

#### Scenario: No match at all
- **GIVEN** page 3 of `payment` is shown without a match and the term occurs nowhere
- **WHEN** the user chooses "Next"
- **THEN** the searches cover rows 200 to the end and then 0 to 199 (`untilRow=200`), and the line reads "No match in the table."

#### Scenario: Wrapped search answered 401
- **GIVEN** a search has continued from the beginning
- **WHEN** its next request is answered 401
- **THEN** the views report it to the host app through the callback and show no row data and no status line
- **AND** no launch token appears in the address bar or in any request

### Requirement: Where the table search starts and when it starts over

"Next" SHALL search after the current match while the grid shows its page, and otherwise from the first row of the page shown. The current match, "Previous" and the status line SHALL be cleared when the term or the match-case option changes, another table or archive is shown (also after Save as), the page is reloaded, or Next starts from another page. Changing the page alone clears nothing.

#### Scenario: Next from the page shown
- **GIVEN** the records of `payment` are shown on page 500 and no match is marked
- **WHEN** the user searches and chooses "Next"
- **THEN** the first search request has `afterRow=49899`

#### Scenario: Changes that start over
- **GIVEN** Next has visited two matches in `payment`
- **WHEN** the user changes the term, or the match-case option, or selects another table and comes back, or Save as opens the copy and the user shows the same table there, or the page is reloaded
- **THEN** in each case no cell is marked, the status line is empty and "Previous" is disabled

#### Scenario: Paging alone keeps the search
- **GIVEN** Next has visited two matches, the second in row 7
- **WHEN** the user goes to page 3 and back to page 1
- **THEN** the cell of row 7 is still marked and "Previous" still goes back to the first match

#### Scenario: Start over after a lost session
- **GIVEN** Next has visited two matches and the session is lost (a request answered 401)
- **WHEN** the views show the session state
- **THEN** no marked cell, no status line and no history remain
- **AND** no launch token appears in the address bar or in any request

### Requirement: Table search is announced to screen readers

The search SHALL announce each change of its state through a polite live region: "Searching" once when the progress line appears, "Match in row {row}, column {name}" for each match (with ", found after continuing from the beginning" after a wrap), "Continued from the beginning", "Stopped at row {current}" and the end texts. Progress updates of the row numbers SHALL NOT be announced.

#### Scenario: Match announced
- **GIVEN** the records of `customer` are shown with a mocked API that answers a match in row 7 with `columns` `[3, 4]`
- **WHEN** the user chooses "Next"
- **THEN** the live region holds "Match in row 8, column last_name"

#### Scenario: Progress not announced
- **GIVEN** a search runs over three requests that each end their budget
- **WHEN** the progress line changes twice
- **THEN** the live region changed once, to "Searching"

#### Scenario: Lost session ends announcements
- **GIVEN** a search is running
- **WHEN** a search request is answered 401
- **THEN** the live region holds no match or progress text
- **AND** no launch token appears in the address bar or in any request
