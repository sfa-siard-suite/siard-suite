# Web App Differences from the Desktop App

The web apps (`siard-web`) take the desktop app (`siard-suite-app`) as the reference for look and behaviour. This document lists every deliberate difference. Each entry names the change that introduced it; its `design.md` in `openspec/changes/archive/` holds the full reasoning.

**Applies to:** *all web apps* when it is part of the shared browse views (`siard-web/frontend-shared`), *local app* when only the local app does it.

## Archive Browsing

### Roles are listed

- **Web app:** the structure tree shows "Roles (n)" between users and privileges; it opens a table with each role's name, admin and description.
- **Desktop:** shows users and privileges, but no roles.
- **Reason:** privileges are often granted to roles (in the Oracle sample `sfdboe.siard`, 16 of 25 go to the roles `PM` and `BI`). Without a roles list, such a receiver cannot be recognised as a role.
- **Change:** `archive-users-roles-privileges`
- **Applies to:** all web apps

### Filtering users, roles and privileges matches every word

- **Web app:** the filter splits the input at spaces and keeps a row when every word appears in one of its columns, ignoring case (`pm references` keeps the one `REFERENCES` privilege granted to `PM`).
- **Desktop:** keeps a row when one column contains the whole input, ignoring case (`pm references` finds nothing). For a single word both behave alike.
- **Reason:** the web app uses the data grid's built-in quick filter, which narrows results better and needs no custom code.
- **Change:** `archive-users-roles-privileges`
- **Applies to:** all web apps
