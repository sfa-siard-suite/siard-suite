# Design

## Context

See proposal.md for the motivation and specs/archive-browsing/spec.md for the behaviour.

Today `SearchScan` (backend-core) scans forward from `afterRow + 1` on a dedicated search cursor and stops at the first row with a matching cell, at the end, or at its budget (20000 rows, 5 s; design D5 of `add-archive-browsing-core`). The server keeps no search state between requests. `TableSearch` (frontend-shared) loops over requests until a match or the end, with a `generation` counter that makes a stale loop drop its answers. `RecordsContent` (`TableViews.tsx`) turns a match into the grid page (`?page=`) and selects the match's row. The records view is remounted per schema/table (`key`), and the whole browser per archive id (`ArchiveBrowser`), which also covers Save as: it opens the copy under a new archive id.

A table is one XML entry in the archive's ZIP, normally deflate-compressed. It can only be decoded from its start, so a position can only be reached by reading every row before it (`RowCursors.skip`), and nothing can be read backwards.
