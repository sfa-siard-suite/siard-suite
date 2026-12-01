## Context

The desktop app shows users and privileges as two tree nodes below the schemas (`TreeBuilder`), each opening a table over the complete list (`UsersOverviewForm`, `PrivilegesOverviewForm`) with a filter (`TableRenderer.applySearchTerm`: a row stays when any column contains the text, ignoring case). siard-api holds the whole metadata in memory (`MetaData.getMetaUser(i)`, `getMetaRole(i)`, `getMetaPrivilege(i)`). The web browse views come from `archive-database-metadata`: `ArchiveBrowser` with `BrowserCard`/`TreePane`/`ContentPane`, `PaneTitle`, the tree in `StructureTree`.

## Goals / Non-Goals

**Goals:**
- Users, roles and privileges as in the desktop, plus roles, reusing the existing browse layout.

**Non-Goals:**
- Paging or server-side search for these lists; effective users through roles; role members.

## Decisions

- **Roles beyond the desktop (deliberate deviation).** Privileges are often granted to roles (`sfdboe.siard`: 16 of 25 go to `PM` and `BI`); without a roles list such receivers cannot be recognised as roles. SIARD stores name, admin and description per role.
- **Complete lists, filtered in the browser.** These are metadata already in memory on the server and usually short. A filter over the complete list is correct here; the desktop's filter is misleading only on its lazily loaded table rows, which the web app searches on the server instead.
- **Three endpoints instead of fields in the archive response.** The archive response is loaded on every page for the tree; privilege lists can be long. The tree only needs the counts, which the archive response carries (`userCount`, `roleCount`, `privilegeCount`). Each endpoint returns a JSON list, as the data is one list with no paging.
- **Values as stored.** `null` for a missing element, the stored text otherwise (an empty `<admin/>` is `""`); `option` is `GRANT`, `ADMIN` or `null`.
- **One grid component, three thin views.** `UsersView`, `RolesView` and `PrivilegesView` each load their list (the typed API client needs each path written out) and pass it with a column definition (label key + field) to one private `AccessListView`, which renders the titled data grid; the routes `users`, `roles`, `privileges` show them.
- **Data grid, not a plain table.** The same MUI X data grid (MIT) as the table rows, with client-side rows: it looks like the table data, as the users and privileges tables do in the desktop; it renders only the visible rows, so long privilege lists stay fast; column resizing and sticky headers come with it. It fills the content pane like the rows grid (`flex: 1`); tests disable virtualisation as `TableView` does.
- **The grid's default quick filter (deliberate deviation from the desktop).** The grid's toolbar quick filter splits the input at spaces and keeps a row when every word appears in one of its columns, ignoring case (`pm references` → the one `REFERENCES` privilege of `PM`). The desktop keeps a row when one column contains the whole text, so `pm references` finds nothing there. For a single word both behave alike; the grid's behaviour narrows results better and needs no custom code. Its field and no-result texts come from the grid's localisation ("Search…", "No results found."), like the grid's other texts.
- **Tree entries after the schemas,** in the same list as the database and the schemas, directly after the schemas, labelled with the count (`Users (2)`), each hidden when its count is 0, as the desktop does. `StructureTree` takes the whole archive response as one prop and reads the database name, schemas and counts from it.
- **Own translations, not the desktop's.** The desktop's texts for these tables are partly untranslated and misspelled ("Priviliges", "Type" in all languages); the web app uses proper de/fr/it/en texts (e.g. de: Benutzer, Rollen, Privilegien, Typ, Objekt, Gewährt von, Empfänger).

## Risks / Trade-offs

- [The generated OpenAPI descriptions of both apps must carry the new paths] → regenerate both in the same task; the drift checks fail otherwise.
