## Why

The local web app's archive view shows the database metadata, schemas, tables and views, but not who had access to the source database. The desktop app lists the archive's users and privileges; the web app needs the same. Privileges are often granted to roles (e.g. 16 of 25 in `sfdboe.siard`), which the desktop shows nowhere, so a receiver like `PM` cannot be recognised as a role.

## What Changes

- The structure tree gets the entries "Users (n)", "Roles (n)" and "Privileges (n)" below the schemas, each only when the archive has at least one.
- Each entry opens a read-only data grid in the content pane, like the table rows: users (name, description), roles (name, admin, description) and privileges (type, object, grantor, receiver, option, description).
- Each grid has the grid's quick filter: a row stays when every word of the entered text appears in one of its columns, ignoring case. This differs slightly from the desktop's filter, which matches the whole text.
- Roles are an addition beyond the desktop app.
- New read-only endpoints `GET /api/archives/{archiveId}/users`, `/roles` and `/privileges` return the complete lists; `GET /api/archives/{archiveId}` additionally returns `userCount`, `roleCount` and `privilegeCount`. Additive, not breaking.

Out of scope: editing, effective users through roles (role grants appear as privileges with the role as type), and every other desktop browsing feature.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `archive-browsing`: the archive metadata response carries three counts; new endpoints for users, roles and privileges; the shared browse views show them in the tree and as tables.

## Impact

- `siard-web/backend-core`: `ArchiveDtos`, `ArchiveResource` (three endpoints, three counts), the committed OpenAPI description and tests.
- `siard-web/local`: its generated OpenAPI description picks up the new paths and fields; no code change.
- `siard-web/frontend-shared`: `StructureTree.tsx`, `ArchiveBrowser.tsx` (routes), the new `AccessListView.tsx` (data grid with quick filter), the grid's localisation moved from `TableView.tsx` into `gridLocale.ts`, i18n (de/fr/it/en), the generated API types, tests and their data (`test/accessLists.ts`).
- `docs/sad`: the new `web-app-differences-from-desktop.md` with this change's two differences, linked from section 1.1 of `software-architecture-documentation.md`.
- No new dependencies. Browser UI and plain Java, so no platform-specific behaviour on Windows, macOS or Linux.
