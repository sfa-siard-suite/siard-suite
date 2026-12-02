## Context

The desktop builds the schema's subtree in `TreeBuilder.createItemsForSchema`: "Types (n)", "Tables (n)", "Routines (n)", "Views (n)", each only when non-empty, all starting collapsed. Types and routines open `TypesOverviewForm` / `RoutinesOverviewForm` (tables with a filter), each type `TypeDetailsForm` (fields + attributes table), each attribute `AttributeDetailsForm`; each routine `RoutineOverviewForm` (fields + parameters table), its child "Parameters (n)" the same form again, each parameter `ParameterOverviewForm`. All values come from siard-api's `MetaType`, `MetaAttribute`, `MetaRoutine`, `MetaParameter`, already in memory. The web browse views come from `archive-database-metadata` and `archive-users-roles-privileges`: `StructureTree` (a flat list per schema, loading `GET .../schemas/{s}` per schema), `PaneTitle`, `MetadataField`/`MetadataFieldGroup`, and the data grid with quick filter in `AccessListView`.

## Goals / Non-Goals

**Goals:**
- Types, attributes, routines and parameters as in the desktop, read-only, with the same layout as the existing pages.

**Non-Goals:**
- Editing (routine source, body and description, attribute and type description in the desktop).
- Pages for the schema and for the "Tables (n)" and "Views (n)" groups; here those groups only fold.

## Decisions

- **Overview fields in the schema response, details per type and routine.** Like tables and views: the tree needs the names anyway, and the overview grids need only a few short fields, so `SchemaDto` gains `types` (`TypeRef`) and `routines` (`RoutineRef`) with those fields and the counts `attributeCount` / `parameterCount` for the tree labels. `GET .../types/{t}` and `.../routines/{r}` return everything else including the full attributes or parameters. Alternative: overview endpoints like `/users` — rejected, the tree would need a second request per schema for names it already gets. No endpoint per attribute or parameter: their pages read the parent's response, which the type or routine page already loaded.
- **Values as stored.** `null` for missing text; cardinality `null` when siard-api reports -1; `nullable` as siard-api reports it (true when the archive omits it); positions are siard-api's (1-based). The routine's row number in its overview is its index + 1, like the desktop's row column.
- **Collapsible groups with MUI `List` + `Collapse`.** Each group and each type or routine gets a toggle button with `aria-expanded`; the label is a link where the entry has a page. No `@mui/x-tree-view`: it would be a new dependency for what `List` + `Collapse` already do, and the tree would have to be rebuilt around it. Groups ("Types (n)" … "Views (n)"), types and routines start collapsed, as in the desktop, except along the current address, so a deep link (e.g. to a table or an attribute) shows its entry. The user's folding is kept while navigating within the archive. Expanding a type or routine loads its details for the attribute or parameter names (a request per type or routine, cached by the query client).
- **"Attributes (n)" under each type (deliberate deviation).** The desktop puts attributes directly under the type but parameters under "Parameters (n)". The web app gives types the same node, for consistency and so the count is visible in the tree. Both nodes are shown only when the count is above 0 (the desktop shows "Parameters (0)", which leads nowhere; a deliberate deviation), and both open their parent's page.
- **Routes.** `schemas/:s/types`, `types/:t`, `types/:t/attributes`, `types/:t/attributes/:a`; the same for `routines`, `parameters`. `attributes` and `parameters` render the parent's page, so the tree marks the node the user selected.
- **Source and body in a multi-line field (deliberate deviation).** The desktop shows them in a one-line `TextField`, which drops the line breaks. The web app shows them in full in a read-only, monospaced, scrolling block that keeps the line breaks (`white-space: pre`), styled like the `MetadataField` value box.
- **Pages from the existing parts.** Detail pages use `PaneTitle` and `MetadataField`; the overview grids and the attribute and parameter tables use the data grid. `AccessListView`'s private grid becomes the shared component `MetadataGrid` (`MetadataGrid.tsx`: columns, rows, quick filter, grid localisation), named like `MetadataField` because both show archive metadata read-only; it is not used for table rows, which `TableView` pages on the server. The title stays outside it: overviews put a `PaneTitle` above it, a type or routine page a subheading ("Attributes", "Parameters") below its fields. Users, roles, privileges, types, routines, attributes and parameters all use it. The attribute and parameter grids have the quick filter too, as every table in a desktop form is filtered by its search.
- **Booleans as Yes/No.** The desktop shows `true`/`false` untranslated; the web app shows Yes/No in the interface language (a translation, not recorded as a difference).
- **Texts from the desktop, corrected.** Labels follow the desktop's (`Quellcode der Routine`, `Name des Attributs`, `Basistyp`), with its misspellings corrected (`Attrbibuts`, `Characteristik`).
- **No test is removed.** Tests that find a table or view link in the tree from the start page (`ArchiveBrowser.test.tsx`; `ArchiveInspectView.test.tsx` and `OpenView.test.tsx` look for `Customers`) first expand its group; their assertions stay the same. Tests that start at a table's address find it in the expanded group.
- **Missing cardinality shown empty everywhere (desktop bug not copied).** The desktop's parameter page shows `-1` (siard-api's "not set") because `ParameterOverviewForm` uses `intToString` instead of `cardinalityToString`; all its other places show it empty. Recorded under a new "Bug Fixes" section of the differences document, separate from deliberate deviations.

## Risks / Trade-offs

- [The tree gets long for schemas with many types and routines (`sfdboe.siard` OE: 7 + 8 + 12 + 13 entries)] → the groups fold, and the tree pane already scrolls on its own.
- [Expanding many types loads one request each] → small metadata responses, cached; only on expand.
- [The generated OpenAPI descriptions of both apps must carry the new paths] → regenerate both in the same task; the drift checks fail otherwise.
