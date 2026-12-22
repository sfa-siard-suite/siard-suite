# Design

## Context

See proposal.md for the motivation and specs/archive-browsing/spec.md for the behaviour.

Today `SearchScan` (backend-core) scans forward from `afterRow + 1` on a dedicated search cursor and stops at the first row with a matching cell, at the end, or at its budget (20000 rows, 5 s; design D5 of `add-archive-browsing-core`). The server keeps no search state between requests. `TableSearch` (frontend-shared) loops over requests until a match or the end, with a `generation` counter that makes a stale loop drop its answers. `RecordsContent` (`TableViews.tsx`) turns a match into the grid page (`?page=`) and selects the match's row. The records view is remounted per schema/table (`key`), and the whole browser per archive id (`ArchiveBrowser`), which also covers Save as: it opens the copy under a new archive id.

A table is one XML entry in the archive's ZIP, normally deflate-compressed. It can only be decoded from its start, so a position can only be reached by reading every row before it (`RowCursors.skip`), and nothing can be read backwards.

## Goals / Non-Goals

**Goals:**
- Keep the server stateless per request (D5 of `add-archive-browsing-core` unchanged): all search state lives in the browser.
- Every row is read at most once per search, also across a wrap-around.
- The search's behaviour is a small state machine that can be unit-tested without the grid.

**Non-Goals:**
- Searching upwards for matches never visited with Next (see D5 below).
- Searching beyond the first 4096 characters of a cell.
- Highlighting the matched text inside a cell.

## Decisions

### D1: The response lists all matching columns of the row

`SearchScan` already reads the whole row to compare its cells; it now collects every matching column instead of returning at the first, and `SearchDto` carries `columns` (`@Schema(required = true)`, empty when nothing was found) instead of `column`. The browser steps through the columns itself, so stepping per cell costs no extra request and reads no row twice.

*Alternative:* an `afterColumn` parameter, so the server continues inside a row. Rejected: after a match the search cursor is past that row, so continuing inside it would reopen the cursor and skip from row 0.

Replacing `column` is a breaking API change; the only client is the shared frontend, which changes in the same change, and the remote app does not mount the browse views yet.

### D2: `untilRow` ends a scan before a row

A wrapped search must end where the search started. Without a bound, its last request would read on up to a whole budget (20000 rows) past the starting row. `untilRow` (exclusive, default the number of rows, 400 when negative) makes the scan answer `complete: true` at that row. A range with nothing in it (`untilRow <= afterRow + 1`) answers `complete: true` without opening a cursor.

*Alternative:* the browser ignores answers past the starting row. Rejected: it wastes up to one budget of reading and shows progress beyond the starting row.

### D3: A search state machine in its own hook

The search's state moves into a hook (`useTableSearch`) with a reducer for its transitions, in `tableSearchState.ts` next to `TableSearch.tsx` (not `tableSearch.ts`: a name differing only in case from the component's would be ambiguous on the case-insensitive file systems of macOS and Windows); `TableSearch` renders it and `RecordsContent` reacts to the current cell. State:

- `history`: visited cells (`{row, column, columns}`), at most 1000, the oldest dropped first, and the index of the current one. A cell keeps its row's `columns`, so Next and Previous step inside a row without a request.
- `status`: `idle` | `searching { origin, phase: "main" | "wrapped", nextRow, request }` | `stopped { origin, phase, nextRow }` | `ended { startedFromMatch }` | `foundAfterWrap`. `origin` holds where the search started: `startCell` (the match it started after, if any), `startRow` and `startPage`.
- `origin`: the page shown when the search started (for "Next after Stop on the starting page", D6) and the cell the search started after, if any (for the wrap's end, D4).

The request loop stays as today (sequential requests, the `generation` counter drops stale answers). Stop, Previous, a reset and leaving the view increment the generation; a request already running on the server finishes within its budget and its answer is ignored, as today.

### D4: Wrap-around

A search started after cell (r, c) first scans from row r + 1 (the further columns of row r are known from the history, D1). At the end (`complete: true`) it continues with `afterRow=-1&untilRow=r`. If that ends without a match, the matching columns of row r left of c (known from the history) are the last candidates; with none, the search ends with "No other match in the table.". A search started at the first row s of the shown page (no current match) wraps with `untilRow=s` and ends with "No match in the table.". Either way each row is read once.

A match found after the wrap sets `foundAfterWrap`, so the line "Match in row {row}, column {name}, found after continuing from the beginning" stays until the next action. The same text is announced, so a screen-reader user hears about the wrap also when the wrapped part was too quick (under 0.5 s) to announce "Continued from the beginning" (found in the review with the user).

### D5: Previous only revisits the history

Previous moves back in `history` without a request; Next after Previous moves forward in it first and searches only after its newest entry. Previous during a running search stops it (D3) and goes back.

*Alternatives considered (discussed with the user):*
- Scanning windows backwards: each window reopens the cursor and skips from row 0, so a backward search over n rows reads about n²/(2 × budget) rows.
- One forward pass from row 0 to the current row, keeping the last match: linear, but always reads every row above the current one, even when the previous match is just above. Kept as a possible follow-up if users ask for it.
- The server remembering matches: needs state between requests, against D5 of `add-archive-browsing-core`.
- Reading the compressed entry backwards or from saved decoder checkpoints: not possible with deflate as `siard-api` reads it.

The history is valid only as a chain of consecutive matches, which is why every way of starting elsewhere resets it (D6).

### D6: Starting point and resets

- Next with a current match whose page is shown: after the current cell (inside its row first, D1).
- Next with a stopped search while the page shown when it started is still shown: continues the stopped search (`afterRow = nextRow - 1`), like Continue.
- Otherwise Next starts at the first row s of the page shown (`afterRow = s - 1`) and resets history and status first.
- Previous does not depend on the page shown: it always goes to the history entry before the current one, also after the user has paged away (decided with the user; rejected: disabling Previous away from the current match's page, which leaves no way back to the match, and returning to the current match first, which gives the first press a different meaning).
- Resets: changing the term or the match-case option (as `changed()` does today), another table or archive (the existing remounts; Save as is covered because it opens the copy under a new archive id), a reload (no state is kept), a lost session (the views drop their content). Paging only changes `?page=` and touches none of the search state.

### D7: Showing the match

`RecordsContent` highlights the match row with the class `search-match-row` (the grid's `getRowClassName`, in the colours of a selected row) instead of selecting it, as it did before this change: the grid's Ctrl+C copies the selected rows whenever there are any, so a selected match row would replace every copied cell (D13). It adds the class `search-match` to the matching cell through the grid's `getCellClassName` (an outline in the theme's primary colour); tests find the marked cell by that class. A `data-match` attribute was dropped: only the cell renderer can set one, and giving it the match would rebuild every column definition on each Next. Scrolling uses the grid's `apiRef.scrollToIndexes({ rowIndex: row, colIndex: column })` (MUI X Data Grid, MIT community tier). With server-side paging the grid counts `rowIndex` from the table's first row, not from the page's (an index within the page is ignored on any page but the first). It is called in an effect that runs when the shown rows contain the match row, so it never scrolls the previous page's rows, and only once per match, so reloading the rows (e.g. when the window regains focus) does not scroll back to it. The grid measures a new page's rows a frame after it gets them and cannot scroll to a row before, so the effect waits, one animation frame at a time and at most 30, until the grid's row positions (`gridRowsMetaSelector`) are known. At 360 px the grid is narrower than one column (minimum 120 px), so the scroll can show only the cell's left edge; the spec says so. The scroll is only checked by the Playwright test, as jsdom has no layout (design D12 of `add-archive-browsing-core`).

### D8: Status line, buttons and announcements

- The status line is rendered under the search field; the "Searching" text appears through a 0.5 s timer started with the search and cleared when it ends. Numbers are formatted with `Intl.NumberFormat(i18n.language)`; row numbers are API rows + 1.
- After a match, the status line shows the current match, "Match in row {row}, column {name}", the same text the live region announces (one function builds both), and after a wrap with ", found after continuing from the beginning". The grid shows no row numbers and a narrow grid may show only a cell's left edge, so the line tells which row and column the match is in; it also always describes the last result, like the other states. Closing a stopped line therefore shows the current match again. (Decided with the user; before, the line stayed empty after a match and only the live region named it.)
- The status line keeps the height of one line with its small buttons when it is empty, so the grid does not move when a line appears or goes (found in the manual check: the grid jumped when the progress line appeared). On a narrow window a long text can still wrap to a second line.
- The row a running or stopped search has reached is the last row an answer covered, but never a row before where the search, or its continuation from the beginning, started. A search stopped before the first answer of its main phase therefore shows its start, and says that nothing was searched: "Stopped at row 501, before any rows were searched.", in the line and in the announcement (chosen with the user over "Stopped at row 501: no match from row 501.", which claims nothing, and over no stopped line at all, which would make Stop behave differently). Stop drops the answer still running, so no row counts as searched, although the server may have read some; Continue searches them again. After the wrap, the rows from the start to the end were searched, so that case keeps the usual text. Before, the stopped line showed the row before the start (found in the manual check: "Stopped at row 500" for a search from row 501), and "row 0" after the wrap.
- Next stays a plain `disabled` button while a search runs, as today.
- Previous is a `ReasonedButton` (`editing/DraftActions.tsx`): focusable `aria-disabled` with the "No earlier match ..." tooltip when there is nothing to go back to. It gets an optional `tooltip` prop for the enabled state ("Back to the previous match found with Next"), which the existing callers do not pass.
- The close button (x) next to Continue on the stopped status line is an `IconButton` with a `Tooltip` ("Don't continue this search") and the same text as its accessible name.
- Shift+Enter is handled in the field's `onKeyDown` (prevents the form submit); plain Enter submits the form (Next) as today.
- Announcements go to a visually hidden `role="status"` element whose text the reducer sets only on a change of state, separate from the visible line, so progress numbers are never read out.

### D9: Texts

New keys in `frontend-shared/src/i18n/{en,de,fr,it}.json` under `search.table` (status texts, Stop, Continue, close, Previous tooltips, announcements) and `button.previous`. The German, French and Italian texts are drafted in this change and reviewed by the user (task). "No search hits" (`search.table.dialog.nodata`) is no longer used by the table search; it is removed if nothing else references it (the metadata search has its own key).

### D10: Test changes (coverage equivalence)

Search of unit, backend and e2e tests for assertions on the replaced field `column` of the search response (`src/**/*.test.tsx`, `e2e/`, `backend-core/src/test`, `local/backend/src/test`):

| Existing assertion | Replacement |
|---|---|
| `SearchTest.matchFound`: `column` is 3 | `columns` is `[3, 4]` (scenario "Match found") |
| `SearchTest.searchCoversOnlyTheDisplayedText`: `column` is 2 | `columns` is `[2]` |
| `CellValuesTest` (data link cells, line 169): `getInt("column")` equals the `COLUMN_DATALINK` index | `getList("columns")` contains that index |
| `ArchiveBrowser.test.tsx` "search jumps to the match": mock answers `column: 1`; asserts row 750 `aria-selected`, `afterRow` sequence `-1, 499`, page offset 700 | mock answers `columns: [1]`; row 750 has the class `search-match-row` instead of `aria-selected` (D7); same other assertions, plus the cell of column 1 marked |

No e2e test and no local backend test asserts on the table search response. Every other assertion of these tests stays as it is.

### D11: Number and boolean query parameters are described with their real type

`afterRow`, `untilRow`, `offset` and `limit` stay `String` parameters in Java and are parsed by `ArchiveResource.parse`, so a value that is not a number keeps answering 400 with problem details (JAX-RS answers 404 when it cannot convert a typed parameter). A `@Parameter(schema = ...)` annotation describes them as `integer` (`int64`) and `matchCase` as `boolean` in the OpenAPI description, so the typed client takes numbers and booleans and the frontend no longer converts with `String(...)`. Decided with the user to do it in this change, as it is small; it also changes the description of the rows endpoint, without a behaviour change.

*Alternative:* typed Java parameters (`Long`, `boolean`). Rejected: a malformed value would answer 404 without problem details.

### D13: Copying a cell's text

The community grid copies on Ctrl+C (Cmd+C) itself: the selected rows if there are any, else the focused cell, through each column's formatted value, and it leaves a native text selection to the browser. Its cells hold `CellDto` objects, so without a formatter it copied `[object Object]` (checked by the user). Each column gets a `valueFormatter` that returns the text the cell shows: the text, with "…" when shortened (the user chose that the copy shows it is incomplete), the size text for a large object, and nothing for an empty cell. The cell renderer shows that same formatted value (`formattedValue`, inside the download link for a large object), so the text is computed once per cell and what is copied is what is shown. Since the search match is no longer a selected row (D7), Ctrl+C always copies the focused cell. Pasting is not offered: the archive's values are read-only here.

### D12: Deviations from the desktop

The desktop asks for the term in a dialog and then filters the rows loaded so far by scrolling, ignoring case (`LazyLoadingTableRenderer.applySearchTerm`); it has no next or previous match. Every behaviour below therefore deviates from it; `docs/sad/web-app-differences-from-desktop.md` lists them in the entry "Searching table rows covers the whole table".

- Next goes to the next matching cell, marks it, highlights its row and scrolls it into view on its page (D1, D7), instead of filtering. Reason: the rows come in pages from the server, and a filter over one page would miss the matches on all others; stepping keeps the paging and the row numbers.
- Previous goes back through the matches found with Next only (D5). Reason: a table can only be read forwards, so an upward search would read every row above the current match.
- A search that runs longer than 0.5 s shows how far it got, with Stop and Continue (D8). Reason: a search through a large table takes many requests and can run for minutes.
- At the end of the table the search continues from the beginning up to where it started, without asking (D4). Reason: the search starts in the middle of the table (D6), so without it the rows above would never be searched.
- The search starts after the current match while its page is shown, else at the first row of the page shown (D6). Reason: the user's place in the table is the page, not a filter.
- Ctrl+C copies the focused cell's text (D13); the desktop's table cannot copy at all. Reason: a cell's text is often cut off by its column's width, and copying it is the usual way to use it elsewhere.

## Risks / Trade-offs

- [Stop does not cancel the request already running on the server; it holds the archive lock until its budget ends (at most 5 s)] → Same as today when a user leaves the view during a search; the budget bounds it.
- [Previous cannot reach a match that was never visited with Next, e.g. after paging far down] → Disabled with a tooltip that says so; an upward search can follow if users ask.
- [`scrollToIndexes` called before the new page's rows are rendered and measured scrolls the wrong rows or not at all] → The effect waits for rows containing the match row and for the grid's row positions (D7); the Playwright test covers a match on another page.
- [Timer-based progress makes unit tests timing-sensitive] → Tests use fake timers and a mocked API with explicit delays.
- [Breaking change of the search response] → One client, changed in the same change; the committed OpenAPI description and its drift check catch a mismatch.

## Migration Plan

None: no stored data changes. The API change and the frontend ship together. Rollback is reverting the change.
