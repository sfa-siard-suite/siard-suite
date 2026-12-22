# Proposal

## Why

The search on a table's records page jumps to the next match and marks its row, but the grid does not scroll to it, so the match is often off screen. In a large table a search runs from request to request with no feedback and no way to stop it, and it ends with "No search hits" without saying which rows it looked at. Users cannot go back to a match they have passed, and a second match in the same row is skipped.

## What Changes

- The grid scrolls the match into view, vertically and horizontally, once the match's page has loaded, and marks the matching cell. The match row is highlighted instead of selected, so that copying is not affected.
- Next steps through every matching cell of a row (left to right) before going to the next row. **BREAKING** (API): the search response replaces `column` with `columns`, the list of all matching columns of the found row. Both web apps use the shared frontend, so no other client is affected.
- New optional search parameter `untilRow`: the scan ends before that row and answers `complete: true`. Used to end a wrapped search where it started, without reading further rows.
- A **Previous** button revisits the matches found with Next, instantly and without a request. The browser remembers at most 1000 visited matches. It is disabled, with a tooltip explaining why, when there is nothing to go back to. Shift+Enter in the search field does the same as Previous.
- A status line below the search shows what a running search does ("Searching from row 751 ... now at row 41,200 of 2,000,000") with a **Stop** button; a stopped search offers **Continue** and a close button (x). Next after Stop on the starting page continues the stopped search.
- At the end of the table the search continues from the beginning without asking, says so, and ends when it is back where it started ("No other match in the table.").
- With no current match, or after the user has left the match's page, Next starts at the first row of the page shown instead of at row 1.
- The history of visited matches and the status line reset when the search term, the match-case option, the table or the archive changes (also after Save as) or the page is reloaded, and when Next starts from another page.
- Screen readers hear the changes of state (searching, match with row and column name, continued from the beginning, stopped, no other match), not every progress update.
- Ctrl+C (Cmd+C) copies the focused cell's text as the cell shows it; before, it copied `[object Object]`.
- New texts in German, French, Italian and English. Deliberate deviations from the desktop are recorded in design.md and `docs/sad/web-app-differences-from-desktop.md`.

Out of scope:

- Searching upwards for matches never visited with Next. A table is stored compressed in the archive and can only be read from its first row forwards, never backwards and not from the middle. To find the nearest match above a row, the server would have to read every row above it again, and the match it wants comes last, so it cannot stop early. In a large table, every Previous would then take as long as a search to the end of the table. Previous over the matches found with Next covers the common case (going back one match too far) instantly and without changing the API. A real upward search can follow if users ask for it; the options are compared in design.md (D5).
- Searching text beyond the first 4096 characters of a cell.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `archive-browsing`: "Bounded search in a table" answers all matching columns of a row and accepts an end row; "Shared browse views" describes the search with Next, Previous, scrolling to the match and the status line; new requirements cover stepping through matches, progress with Stop and Continue, wrapping around and when the search starts over.

## Impact

- `siard-web/backend-core`: search scan, resource and DTO (`columns`, `untilRow`); committed `openapi.yaml` and the app descriptions that contain it.
- `siard-web/frontend-shared`: `TableSearch` and the records view (`TableViews`), typed API client, i18n keys (de, en, fr, it).
- `siard-web/local/frontend/e2e`: a Playwright test for scrolling to a match, as jsdom has no layout.
- Existing tests that assert `column` in search responses are adapted (listed in design.md).
- `docs/sad/web-app-differences-from-desktop.md`: updated and new entries.
- No new dependencies. Runs on Windows, macOS and Linux like the rest of the web apps. The remote app gets the behaviour once it mounts the shared browse views.
