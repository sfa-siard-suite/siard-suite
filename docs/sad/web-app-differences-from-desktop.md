# Web App Differences from the Desktop App

The web apps (`siard-web`) take the desktop app (`siard-suite-app`) as the reference for look and behaviour. This document lists every deliberate difference. Each entry names the change that introduced it; its `design.md` in `openspec/changes/archive/` holds the full reasoning.

**Applies to:** *all web apps* when it is part of the shared browse views (`siard-web/frontend-shared`), *local app* when only the local app does it.

## Archive Browsing
### Searching table rows covers the whole table

- **Web app:** the search runs on the server over all rows and jumps to the next match; it compares the first 4096 characters of each cell.
- **Desktop:** filters only the rows loaded so far by scrolling, so a match further down is not found; it compares the full text, including long texts (CLOB).
- **Reason:** the web app's rows are not all in the browser, so it searches on the server. Whether matches beyond 4096 characters matter is open, to be confirmed with the users.
- **Change:** `add-archive-browsing-core`
- **Applies to:** all web apps

### Roles are listed

- **Web app:** the structure tree shows "Roles (n)" between users and privileges; it opens a table with each role's name, admin and description.
- **Desktop:** shows users and privileges, but no roles.
- **Reason:** privileges are often granted to roles (in the Oracle sample `sfdboe.siard`, 16 of 25 go to the roles `PM` and `BI`). Without a roles list, such a receiver cannot be recognised as a role.
- **Change:** `archive-users-roles-privileges`
- **Applies to:** all web apps

### Filtering lists of metadata matches every word

- **Web app:** in the lists of users, roles, privileges, types, attributes, routines, parameters, tables, views and a view's columns, the filter splits the input at spaces and keeps a row when every word appears in one of its columns, ignoring case (`pm references` keeps the one `REFERENCES` privilege granted to `PM`).
- **Desktop:** keeps a row when one column contains the whole input, ignoring case (`pm references` finds nothing). For a single word both behave alike.
- **Reason:** the web app uses the data grid's built-in quick filter, which narrows results better and needs no custom code.
- **Change:** `archive-users-roles-privileges`, extended to types and routines by `archive-routines-types` and to tables and views by `archive-schema-overviews`
- **Applies to:** all web apps

### Types and routines list their attributes and parameters the same way

- **Web app:** in the structure tree, a type lists its attributes under an "Attributes (n)" node and a routine its parameters under a "Parameters (n)" node; each node opens its type's or routine's page. A type without attributes or a routine without parameters has no such node and cannot be expanded.
- **Desktop:** lists a type's attributes directly under the type, but a routine's parameters under a "Parameters (n)" node, which it shows even as "Parameters (0)".
- **Reason:** types and routines look the same in the tree, the number of attributes is visible without opening the type, and an empty node leads nowhere (the page already shows the empty table).
- **Change:** `archive-routines-types`
- **Applies to:** all web apps

### A routine's source and body and a view's queries are shown on several lines

- **Web app:** shows a routine's source code and body and a view's original and standard SQL query in full, in a monospaced block that keeps the line breaks and scrolls when it is long or wide.
- **Desktop:** shows them in a one-line field, which drops the line breaks.
- **Reason:** code on one line is hard to read. The block can only show the line breaks the archive keeps: SIARD Suite writes them escaped and keeps them; an archive with raw line breaks in its XML is read as one line by both apps.
- **Change:** `archive-routines-types`, extended to views by `archive-schema-overviews`
- **Applies to:** all web apps

### The schema opens its own page

- **Web app:** selecting a schema in the structure tree opens a page with the schema's name and description and a link to each of its groups ("Types (3)", "Tables (2)", ...).
- **Desktop:** selecting a schema opens the same tables overview as "Tables (n)".
- **Reason:** database tools such as DBeaver, pgAdmin and SSMS show a schema's own properties there and let its folders show their contents; a schema with only types or routines would otherwise open an empty tables list.
- **Change:** `archive-schema-overviews`
- **Applies to:** all web apps

### The types overview shows the number of attributes

- **Web app:** the types overview has a last column "Attributes" with each type's number of attributes.
- **Desktop:** the types overview has no such column.
- **Reason:** consistent with the routines overview's number of parameters, and the count is useful without opening each type.
- **Change:** `archive-schema-overviews`
- **Applies to:** all web apps

### A detail page's heading names its kind and the object

- **Web app:** the heading of a schema, table, view, type, attribute, routine or parameter page shows the kind as a small caption above the object's name ("Table" above "TSIMPLE").
- **Desktop:** the pane title shows only the kind ("Table"); the name appears in the form's first field.
- **Reason:** the heading alone tells which object is shown, without reading the fields, and a screen reader reads kind and name as one heading ("Table TSIMPLE").
- **Change:** `archive-schema-overviews` (the name as heading since the first archive pages)
- **Applies to:** all web apps
## Bug Fixes

Desktop behaviour the web apps do not copy because it is a bug, not a decision.

### A missing cardinality is shown empty

- **Web app:** shows an empty cardinality for an attribute or parameter that is not an array, everywhere.
- **Desktop:** shows it empty in the attribute page and in the attributes and parameters tables, but `-1` (siard-api's "not set") on the parameter page, which uses a different converter (`ParameterOverviewForm`).
- **Reason:** `-1` is an internal value, not a cardinality.
- **Change:** `archive-routines-types`
- **Applies to:** all web apps
