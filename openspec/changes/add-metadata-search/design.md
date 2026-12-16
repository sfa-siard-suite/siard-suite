# Design

## Context

See proposal.md for the motivation and specs/archive-metadata-search for the behaviour.

- Desktop reference: `SearchMetadataDialogPresenter`, `TreeItemsExplorer` and `MetaSearchTerm` in `siard-suite-app`. The explorer walks every node of the browse tree and tests each top-level `ReadOnlyStringProperty`/`ReadWriteStringProperty` of the node's form with `Pattern.quote(term)` and `CASE_INSENSITIVE` (ASCII-only folding). Hits are grouped per node in a `HashMap` (random order) and shown as `count  SIARD > Schemas (1) > ... > name` in a 700 × 500 dialog whose list scrolls horizontally when a path is long. Grids inside a form and records are never searched.
- The web backend keeps each opened archive as a siard-api `Archive` in `ArchiveRegistry`; `metadata.xml` is parsed on open, so all metadata is in memory. An `ArchiveLease` gives a request exclusive use of the archive.
- Edits live in the browser as a draft (`frontend-shared/src/archive/editing/draft.ts`), keyed by the archive API path (`""`, `/schemas/0/tables/1/columns/2`, ...) and field, the same format `MetadataEdits` validates for `POST .../metadata`. The browse routes mirror these paths (`useNodeChanged` already turns a change's path into the page route).

## Goals / Non-Goals

**Goals:**
- One search endpoint in `backend-core`, used unchanged by the local and the remote app.
- Hits that open the exact page showing the matched value, also for unsaved values.

**Non-Goals:**
- Highlighting the matched fields on the opened page (possible follow-up).
- Searching records (the records page has its own search) or grids (they have the quick filter).
- Adding an × to the other web dialogs (follow-up, see below).

## Decisions

### D1. Search in the backend, over the in-memory metadata
The frontend loads metadata page by page, so it cannot search the whole archive. The backend walks the `Archive` model (database, schemas, tables and their columns, views and their columns, types and their attributes, routines and their parameters) under one `ArchiveLease`. No time or row budget is needed: no ZIP entry and no record is read, and the cost is linear in the number of metadata values (a large archive with 50,000 objects × ~10 fields is about 500,000 substring tests, tens of milliseconds). Alternative: client-side search after loading all metadata, rejected because it needs a new "all metadata" endpoint and a large payload.

### D2. The searched fields are the fields each web page shows
For each object kind the search tests exactly the scalar fields its web page shows (the fields of the browse API DTO that the page renders, including the name), not the desktop form's fields. Where the web page deliberately differs from the desktop (roles, LOB folder shown as stored, attribute/parameter nodes), a hit always opens a page that shows the matched value. Yes/No fields (a column's or attribute's nullable, a type's instantiable and final) are not searched: the page shows them as Yes/No in the interface language, which the backend does not know, and a search for "yes" is of no use; numbers are searched as their decimal text and the archival date as its ISO date, as the pages show them. Field keys in the response are the DTO property names (`name`, `description`, `rows`, `lobFolder`, ...); the frontend maps them to the labels its pages already use. The web pages of a table, view, column, type, attribute, routine and parameter show the name only in the heading (`PaneTitle`), not as a labelled field; a match in such a name is labelled with a new generic `Name`. The database and schema pages show their name as a field, so their labels ("Name of the database", "Name of the schema") are reused. The desktop's per-kind name labels (`archive.table.field.name` = "Name of the table", ...) exist in the i18n files but no web page uses them, so they are not reused. One list of field extractors per kind in the backend and a frontend label map keyed by field keep both sides aligned: the field keys are an enum in the OpenAPI description, and the label map is typed as a record over that enum, so a new key without a label fails `tsc`.

### D3. Each value once, on its owner's page
Schema fields appear only on the schema page, table fields only on the table page, although the group pages and "Records (n)" repeat some of them. This matches how the tree marks changed fields (a change belongs to one path). Group pages, "Records (n)", "Schemas (n)" and users/roles/privileges (grid-only pages) never produce hits.

### D4. Request and response
`POST /api/archives/{archiveId}/metadata/search`, body `{q, changes: [{path, field, value}], offset}`, answer `{total, offset, hits: [{path, kind, name, parents, fields}]}`. POST because the request carries the draft; it changes nothing. `kind` is an enum (`database`, `schema`, `table`, `view`, `column`, `type`, `attribute`, `routine`, `parameter`). Each answer holds at most 100 hits (a fixed batch, the dialog's "Show more"); there is no `limit` parameter, as no client needs another size and a fixed size bounds every response. `offset` ≥ 0 and `q` must not be blank; violations answer 400. Changes are validated with the existing `MetadataEdits` path and field rules (unknown path or field: 400) but not applied to the archive: the search reads a change's value in place of the saved value of that path and field. `total` counts pages, not fields. `name` and `parents` come from the backend so the frontend needs no extra request to label a hit; for a column, attribute or parameter `parents` is `[schema, table/view/type/routine]`, for a table `[schema]`, for a schema and the database `[]`.

### D5. Matching
`Pattern.compile(Pattern.quote(q), CASE_INSENSITIVE | UNICODE_CASE)`, compiled once per request (the desktop compiles once per field). Literal matching as on the desktop; Unicode folding added (deviation). `ß`/`ss` stays unmatched, as with any case folding.

### D6. Tree order and stateless paging
The walk follows the order of the fully expanded web tree (database, schemas in archive order, per schema types with their attributes, tables with their columns, routines with their parameters, views with their columns), so the same request always yields the same list. Each request runs the full search and slices `[offset, offset + 100)`; the server keeps no search state. Alternative: a server-side result cursor, rejected as unnecessary for millisecond searches and a source of eviction and cleanup logic.

### D7. Dialog
In `frontend-shared`, a `MetadataSearchDialog` opened by a "Search metadata" button at the top right of the content pane (`ArchiveBrowser.tsx`, aligned with the page title like the desktop's `metaSearchButton`). Layout like the desktop's dialog: title and text, then a form with the field and the Search button next to it (the pattern of `TableSearch.tsx`; Enter submits), then one line with the total, "Found on n pages" (singular "Found on 1 page", i18next plural forms in all four languages; German "Auf n Seiten gefunden"), and the hit list. The total counts pages, as each entry is one page; the wording avoids "hits", which the field counts of the entries would make ambiguous. There is no "showing 100 of n": "Show more" already says that more exist. With no hits the line is replaced by the "nothing found" text. The × (MUI `IconButton`, accessible name "Close") sits at the top right as in the desktop's `closeButton`; Escape and backdrop click close via MUI. Hits are a list of buttons; line 1 is the page heading as `PaneTitle` shows it: kind caption and name, and "SIARD file" (`archive.metadata.title`) for the database, whose page heading has no kind and no name; a database hit has no line 2 plus `n: label, label`, line 2 the parents joined by ` > ` in `text.secondary`. Lines wrap; no horizontal scrolling. The list scrolls; "Show more" is its last entry (not pinned), appends the next batch and keeps the scroll position. Clicking a hit navigates to `mountPath + path` and closes the dialog. The draft is read with `useDraft()` and sent as `changes` with each request (empty in the remote app). Errors use the browse views' existing handling (`useReportError`, session warning on 401, closed-archive message on 404).

### D8. No auto-refresh
Shown hits are not refetched on window focus; a new search reflects the current archive and draft. This keeps "Show more" consistent with the first batch in the normal case.

### D9. Drafts in two tabs and a save in between
Tab A and tab B have different drafts; B saves, A searches. The backend searches the archive's current content (with B's saved values) with A's changes in place of the saved values of the fields A changed, so A searches a merged version: B's values for the fields only B changed, A's values for the fields A changed.

The browse pages show the same merged version. Their queries use React Query's default `refetchOnWindowFocus` (only the lost-archive list in `ArchiveInspectView` turns it off), so when A gets the focus back its pages reload the archive's current values and the draft keeps showing A's values over them (`ArchiveEditor` already expects a newer revision on such a reload). A page not shown at that moment loads the current values when it is opened. A hit therefore always opens a page that shows the matched value.

What does not reload are the hits already shown in A's dialog (D8): they stay as they were until A searches again, and a "Show more" after B's save comes from the merged version (see Risks). A field changed in both tabs shows and searches A's value; saving A then answers 409 `archive-changed` as specified in `archive-metadata-editing`, so the merge is never written without the user's decision. The search sends no `revision` and never answers 409: it only reads, and blocking it would hide hits the pages already show.

### Deviations from the desktop (to record in `docs/sad/web-app-differences-from-desktop.md`)
| Web app | Desktop | Reason |
|---|---|---|
| Case folding for all Unicode letters | ASCII only (`CASE_INSENSITIVE` without `UNICODE_CASE`) | German, French and Italian metadata: `änderung` must find `ÄNDERUNG` |
| Each value once, on its owner's page; fields as the web page shows them | Every form field of every node, incl. group nodes | No duplicate hits; a hit always opens a page showing the value |
| Hits in tree order | Random (`HashMap`) | Stable paging, predictable list |
| Hit = page title, `n: fields`, parents in grey; wraps | `n  SIARD > Schemas (1) > ... > name`, horizontal scrolling | Readable without scrolling sideways; shows what matched |
| Search button next to the field, Enter searches | Search in the bottom button row, Enter does nothing | Same as the records search |
| Only the × closes (and Escape, click outside); no bottom row | × and a bottom close button | The bottom row would hold a single button |
| 100 hits at a time with "Show more" | All hits at once | Bounded response and DOM on large archives |
| Yes/No fields (nullable, instantiable, final) are not searched | Searched as the untranslated `true`/`false` (`Converter.booleanToString`), so `true` finds every nullable column | The page shows Yes/No in the interface language, which the backend does not know; a hit must open a page showing the matched text, and `true` or `ja` would list nearly every column |
| Unsaved draft is searched | Live model is searched | Same outcome; the draft is in the browser, so it travels with the request |

## Risks / Trade-offs

- [A save from another tab between two requests of one search shifts the list, so "Show more" can repeat or skip hits, and the hits shown before the save may name values that are no longer current] → Accepted known limitation, stated in the spec; a new search fixes it. Searching a merged version of the archive and the own draft is intended (D9).
- [Backend field extractors and frontend pages drift apart, so a hit opens a page not showing the value] → One extractor per kind next to the DTO mapping in `ArchiveResource`; a backend test per kind on `sample.siard` asserts the field keys; the frontend label map is typed by the generated OpenAPI enum of field keys so a new key without a label fails `tsc`.
- [A one-letter term on a huge archive returns a large `total` and runs the walk again for each batch] → Each walk is in memory and short; the lease is held only for the walk.
- [The lease is exclusive, so a search blocks other requests on the same archive for its duration] → Duration is milliseconds; no budget needed.

## Migration Plan

New endpoint and UI only; no data or API migration. Rollback is reverting the change.

## Follow-ups

- Add the desktop's × to the other web dialogs (`SaveDialogs`, `FileChooserDialog`, `InspectActions`, `ArchiveView`, wizard); they currently leave it out without a recorded deviation.
- Optionally highlight the matched fields on the page opened from a hit.
