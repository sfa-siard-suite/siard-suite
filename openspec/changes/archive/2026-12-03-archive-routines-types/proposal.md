## Why

The local web app's archive view shows a schema's tables and views, but not its user-defined types and routines. The desktop app shows both, down to each type's attributes and each routine's parameters. The web app needs the same to replace the desktop's archive browsing.

## What Changes

- Each schema in the structure tree gets collapsible groups in the desktop's order: "Types (n)", "Tables (n)", "Routines (n)", "Views (n)", each only when the schema has at least one. Tables and views move into their groups; their links stay the same.
- "Types (n)" opens a read-only grid of the schema's types: name, category, instantiable, final, base, description.
- Each type opens its page: its fields and a table of its attributes (name, type, cardinality). Below it, "Attributes (n)" (an addition beyond the desktop, for consistency with parameters) opens the same page and lists the attributes. Each attribute opens its page: name, position, SQL type, UDT schema, UDT name, original type, allows null, default value, cardinality, description.
- "Routines (n)" opens a read-only grid of the schema's routines: row, name, specific name, characteristics, return type, number of parameters.
- Each routine opens its page: name, specific name, source, body, characteristics, return type, description and a table of its parameters (position, name, mode, type, cardinality). Below it, "Parameters (n)" opens the same page and lists the parameters, as in the desktop. Each parameter opens its page: name, position, mode, type, type schema, type name, original type, cardinality, description.
- Source and body are shown in full in a scrollable, multi-line, monospaced field that keeps the line breaks; the desktop shows them in a one-line field.
- The overview grids use the data grid with its default quick filter, like users, roles and privileges.
- Everything is read-only. The desktop lets the user edit a routine's source, body and description and an attribute's description; editing comes in a later change.
- `GET /api/archives/{archiveId}/schemas/{s}` additionally returns the schema's `types` and `routines` with their overview fields. New read-only endpoints `GET /api/archives/{archiveId}/schemas/{s}/types/{t}` and `/schemas/{s}/routines/{r}` return a type with its attributes and a routine with its parameters. Additive, not breaking.

Out of scope: editing; pages for the schema and for the "Tables (n)" and "Views (n)" groups (the desktop's schema, tables and views overviews).

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `archive-browsing`: the schema response carries types and routines; new endpoints for a type and a routine; the shared browse views group a schema's entries and show types, attributes, routines and parameters.

## Impact

- `siard-web/backend-core`: `ArchiveDtos`, `ArchiveResource` (schema response, two endpoints), the committed OpenAPI description and tests.
- `siard-web/local`: its generated OpenAPI description picks up the new paths and fields; no code change.
- `siard-web/frontend-shared`: `StructureTree.tsx` (collapsible groups), `ArchiveBrowser.tsx` (routes), new views for the overviews, a type, an attribute, a routine and a parameter, i18n (de/fr/it/en), the generated API types, tests and their data.
- `siard-web/local/frontend`: e2e or component tests that find tables in the tree, if the grouping changes how they find them.
- `docs/sad/web-app-differences-from-desktop.md`: this change's differences.
- No new dependencies. Browser UI and plain Java, so no platform-specific behaviour on Windows, macOS or Linux.
