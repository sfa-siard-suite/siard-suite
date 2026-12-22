# Tasks

## 1. Approval of the test changes

- [x] 1.1 Ask the user to approve the replaced assertions listed in design.md D10 (`SearchTest`, `CellValuesTest`, `ArchiveBrowser.test.tsx`); done when the user has approved them in the conversation. No assertion of D10 is changed before.

## 2. Search API: all matching columns and an end row

- [x] 2.1 `SearchScan` collects every matching column of the found row, `SearchDto` carries `columns` (required, ascending, empty when nothing found) instead of `column`; adapt `SearchTest` and `CellValuesTest` as in D10 and verify `./gradlew :siard-web:backend-core:test --tests '*SearchTest' --tests '*CellValuesTest'` passes (scenarios "Match found", "Continue after a match and reach the end", "Search covers only the displayed text").
- [x] 2.2 Add `untilRow` to `ArchiveResource.search` and `SearchScan` (exclusive, 400 when negative, `complete: true` at the bound, empty range without opening a cursor); add tests for the scenarios "Search ends before the end row", "Empty range", the `untilRow=-1` case of "Invalid search input" and "Search needs a session"; verify the same test command passes and `SearchBudgetTest` still passes.
- [x] 2.3 Regenerate the committed OpenAPI description and the frontend's typed client (`JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR ./gradlew :siard-web:backend-core:openApiUpdate` or the project's equivalent task), adapt the mock in `ArchiveBrowser.test.tsx` as in D10, and verify `./gradlew :siard-web:check` passes.

- [x] 2.4 Describe `afterRow`, `untilRow`, `offset`, `limit` as `integer` and `matchCase` as `boolean` in the OpenAPI description, keeping the `String` parsing (D11); pass numbers and booleans in `TableSearch` and `TableViews`; regenerate the three `openapi.yaml` files and verify they show the new types, `SearchTest` and `PagingTest` (400 for malformed values) still pass, and `./gradlew :siard-web:check` passes (the existing frontend tests check the `offset` and `afterRow` values in the request URLs).

## 3. Search state in the browser

- [x] 3.1 Create `useTableSearch` with its reducer (D3): history of at most 1000 cells, Next inside a row and across rows, Previous, Next replaying the history, run states, starting point and resets (D6), wrap-around with `untilRow` (D4); unit-test the reducer for the scenarios of "Next steps through every matching cell", "Previous revisits matches found with Next", "Table search continues from the beginning" and "Where the table search starts and when it starts over"; verify with `npm test` in `siard-web/frontend-shared`.
- [x] 3.2 Rebuild `TableSearch` on the hook: Previous as `ReasonedButton` with the new optional enabled `tooltip` prop, Shift+Enter, status line with the 0.5 s timer, Stop, Continue, close button, number formatting, hidden live region (D8); component tests with fake timers for the scenarios of "Table search shows its progress and can be stopped" and "Table search is announced to screen readers", including the 404 and 401 cases; verify `npm test` in `siard-web/frontend-shared` passes and the existing `ReasonedButton` tests still pass.
- [x] 3.3 Add the texts to `en.json` and draft `de.json`, `fr.json`, `it.json` (D9); remove `search.table.dialog.nodata` if nothing references it; verify `keys.test.ts` and the "Language" scenario test pass.
- [x] 3.4 User step: review the German, French and Italian texts drafted in 3.3. Not marked done without the user's confirmation.

## 4. Showing the match in the grid

- [x] 4.1 In `RecordsContent`, mark the matching cell (`getCellClassName`, class `search-match`) next to the row selection and scroll to it with `apiRef.scrollToIndexes` once the match's page rows are shown (D7); extend "search jumps to the match" in `ArchiveBrowser.test.tsx` with the marked cell and add tests in `TableSearch.test.tsx` for "Match on the page already shown" (no rows request for another page), "Search answered 401", "Window regains focus", "Paging alone keeps the search" and the remount cases of "Changes that start over" (table, reload; the archive id case is the Save as test of 4.3); verify `npm test` in `siard-web/frontend-shared` passes.
- [x] 4.2 Add a Playwright test in `siard-web/local/frontend/e2e/` that opens `sfdbsakila.siard` (from `siard-api/src/test/resources/testfiles/`) at 360 × 640 px, shows the records of `customer`, searches `WILSON` on page 1 (no rows request for another page) and then `DELVALLE`, and checks that page 6 is shown and the marked cell of row 597, column 3 is in view: its whole height below the column headers and its left edge; verify with `JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR ./gradlew :siard-web:local:e2eTest` run as its own command.
- [x] 4.3 Add a test for "Changes that start over" after Save as in the local app (`ArchiveEditing.test.tsx` or `ArchiveInspectView.test.tsx`): Next visits a match, Save as opens the copy, the same table shows no marked cell and a disabled Previous; verify `npm test` in `siard-web/local/frontend` passes.
- [x] 4.4 Highlight the match row with `getRowClassName` (class `search-match-row`) instead of the grid's selection (D7), and give each records column a `valueFormatter` returning the cell's shown text (D13); switch the tests that check the match row's `aria-selected` to the class, and add tests for the scenarios of "Copying a cell's text" (clipboard stubbed); verify `npm test` in `siard-web/frontend-shared` and `siard-web/local/frontend` pass.
- [x] 4.5 Keep the status line's height when it is empty, and show the stopped row like the running one (never before the start), both found in the manual check (D8); component tests for "Stop before the first answer" and a Playwright test for "The grid stays in place"; verify `npm test` in `siard-web/frontend-shared` and `./gradlew :siard-web:local:e2eTest` pass.
- [x] 4.6 Say "Stopped at row {current}, before any rows were searched." in the status line and the announcement when the search was stopped before the first answer of its main phase (D8); new text `archive.search.stoppedAtStart` in en, de, fr, it; adapt the "Stop before the first answer" component tests; verify `npm test` in `siard-web/frontend-shared` passes.
- [x] 4.7 User step: review the German, French and Italian drafts of `archive.search.stoppedAtStart` from 4.6. Not marked done without the user's confirmation.
- [x] 4.8 Show the current match in the status line, "Match in row {row}, column {name}", and after a wrap "…, found after continuing from the beginning", and announce the same text (D4, D8); texts `archive.search.match` (was `announce.match`) and `archive.search.matchAfterWrap` (replaces `foundAfterWrap`) in en, de, fr, it; adapt the component tests; verify `npm test` in `siard-web/frontend-shared` and `siard-web/local/frontend` pass.
- [x] 4.9 User step: review the German, French and Italian drafts of `archive.search.matchAfterWrap` from 4.8. Not marked done without the user's confirmation.

## 5. Documentation

- [x] 5.1 Update `docs/sad/web-app-differences-from-desktop.md`: the entry "Searching table rows covers the whole table" describes Next and Previous per matching cell with the cell marked and scrolled into view, the progress line with Stop and Continue, the wrap-around and the start at the page shown, against the desktop's filter of loaded rows; add the upward search as a suggested follow-up; change `improve-table-search`, applies to all web apps. Verify the entry names this change and every deviation listed in design.md.
- [x] 5.2 Add an entry "A cell's text can be copied" to `docs/sad/web-app-differences-from-desktop.md` (D12, D13): Ctrl+C copies the focused cell as shown, the desktop's table cannot copy; change `improve-table-search`, applies to all web apps.

## 6. Integration

- [ ] 6.1 Run `./gradlew :siard-web:check` as its own command and verify it passes.
- [x] 6.2 User step: after pushing, check the CI run's backend tests on `windows-latest` (search and cell value tests) and the e2e job pass; report the result. Not marked done without the user's report.
- [x] 6.3 Manual check with the local app (any OS): open `sfdbsakila.siard`, table `payment`, search a value that does not occur, and confirm the progress line, Stop, Continue, the close button and the "No match in the table." text; with a screen reader or the browser's accessibility panel, confirm only the state changes are announced.
