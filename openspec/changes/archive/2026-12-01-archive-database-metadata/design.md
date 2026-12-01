## Context

`GET /api/archives/{archiveId}` (backend-core `ArchiveResource.archive()`) already maps siard-api's `MetaData` to `ArchiveDto` for eight fields. `ArchiveBrowser.tsx` shows `dbName` as a heading above `StructureTree` and renders nothing at its index route. The desktop app shows the metadata in `MetadataDetailsForm` (siard-suite-app). Shared API types are generated from the committed `openapi.yaml` of backend-core (`openApiUpdate`, checked by `openApiCheck`).

## Goals / Non-Goals

**Goals:**
- One more read-only view in the shared browse views, reusing the archive request the tree already makes.

**Non-Goals:**
- Editing, the desktop's "save" action, and detail views for schemas, columns, users or privileges.

## Decisions

- **Extend `ArchiveDto` instead of a new endpoint.** The four missing fields are on the same `MetaData` object and the view needs the request the tree already makes (React Query deduplicates it). A separate `/metadata` endpoint would duplicate eight fields.
- **`lobFolder` as the string of the archive's URI** (`MetaData.getLobFolder().toString()`), `null` when absent. The desktop shows only `URI.getPath()`, which drops scheme and authority of an absolute URI; the web view shows the value as stored.
- **Index route of the browse views is the metadata view.** Its link is the mount path; the tree's `NavLink` gets `end` so it is marked only on the exact address, not on every table below it.
- **Database entry is part of `StructureTree`,** rendered as the first list item above the schemas, so the tree stays one navigation list; the `h2` heading in `ArchiveBrowser` is removed.
- **Laid out like the desktop form, but as text:** a "SIARD file" title (the desktop's view title), the desktop's two field groups, each field a small grey label above a white box with the desktop's grey frame and 30 px height. The values are description-list text (`<dl>`), not read-only text fields, so nothing suggests editability and the scenario "no input field" holds.
- **Browser framed like the desktop's archive browser:** the grey page stays as the outer frame, the browser is a white card (desktop `main-container`) with a white tree bordered `#e4e7eb` and a grey content pane (desktop `table-container`) whose title is underlined like the desktop's header bar. This applies to tables and views too, as they share the pane. As in the desktop, the browser fits the window height: the tree and the content pane scroll on their own, and a table's grid fills the pane below its title and search and scrolls its rows inside, keeping column headers and paging in view.
- **Archive pages use the full window width:** the local app's layout lifts its 1200 px limit for `/archives/*` (`useMatch` in `App.tsx`), as the desktop's archive browser grows with the window. The other pages keep the limit; in the desktop their content has a fixed width too.
- **Desktop colours are theme entries:** `palette.border.pane` (`#e4e7eb`) and `palette.border.field` (`#b0afaf`) in the shared theme, next to the other desktop colours, instead of literals in components. A host app must therefore provide the shared theme, as `ArchiveBrowser`'s doc comment states.
- **Styles live in small named building blocks:** `PaneTitle` (a pane title with the header line), `MetadataField` and `MetadataFieldGroup` (a read-only field with its `styled()` value box, and their `<dl>`), and the panes `BrowserCard`, `TreePane` and `ContentPane` in `ArchiveBrowser.styles.ts`, so the views' markup shows only structure. The coming schema, table, column, user and privilege metadata views reuse `PaneTitle` and `MetadataField`; no theme typography variant, as the label style is not used elsewhere.
- **Labels reuse the desktop's translations** (`archiveDetails.label*` in siard-suite-app's i18n properties) copied into frontend-shared's de/fr/it/en JSON under a new `archive.metadata.*` group, without the desktop's "(Optional)" suffixes that belong to its edit form.
- **Archival date formatted with `Intl.DateTimeFormat`** in the interface language with two-digit day and month (`de` → `01.02.2018`), parsed from the ISO date without time zone shift.

## Risks / Trade-offs

- [The local app's generated OpenAPI must also carry the new fields] → regenerate both descriptions in the same task; the existing drift checks fail otherwise.
- [Showing the raw connection URL could expose a credential embedded in it] → the desktop shows the same value and the archive stores it as is; SIARD connection URLs do not normally hold passwords. No masking in this change.
