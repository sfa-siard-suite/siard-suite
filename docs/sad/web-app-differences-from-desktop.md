# Web App Differences from the Desktop App

The web apps (`siard-web`) take the desktop app (`siard-suite-app`) as the reference for look and behaviour. This document lists every deliberate difference. Each entry names the change that introduced it; its `design.md` in `openspec/changes/archive/` holds the full reasoning.

**Applies to:** *all web apps* when it is part of the shared browse views (`siard-web/frontend-shared`), *local app* when only the local app does it.

An entry with a **Suggested follow-up** line is a gap the web apps could close later, not a final decision.

## Archive Browsing

### Table rows come in pages of 100

- **Web app:** a table shows 100 rows per page with paging controls; the server reads only the requested page.
- **Desktop:** one list that loads 100 rows at a time while scrolling and keeps every loaded row.
- **Reason:** the rows stay on the server and only the shown page travels to the browser; 100 is the most the free MUI X data grid allows per page.
- **Change:** `add-archive-browsing-core`
- **Applies to:** all web apps

### Searching table rows covers the whole table

- **Web app:** the search runs on the server over all rows and compares the first 4096 characters of each cell. "Next" goes to the next matching cell, also within the same row: it shows the cell's page, highlights its row, marks the cell, scrolls it into view and names its row and column below the search ("Match in row 8, column last_name"). "Previous" goes back through the matches found with Next. The search starts after the current match while its page is shown, else at the first row of the page shown; at the end of the table it continues from the beginning up to where it started, without asking. A search that runs longer than half a second shows how far it got ("Searching from row … now at row … of …"), with Stop, and a stopped search can be continued with Continue or closed.
- **Desktop:** asks for the term in a dialog and filters the rows loaded so far by scrolling, so a match further down is not found; it compares the full text, including long texts (CLOB). It shows only the matching rows, marks no cell and has no next or previous match.
- **Reason:** the web app's rows are not all in the browser, so it searches on the server and steps from match to match, which keeps the paging and the row numbers. A table can only be read forwards, so "Previous" revisits the matches found with Next instead of searching upwards, which would read every row above the current match. A search through a large table takes many requests, so it shows its progress and can be stopped. Whether matches beyond 4096 characters matter is open, to be confirmed with the users.
- **Suggested follow-up:** if users need it, search whole long texts, read as a stream with a character budget next to the row and time budgets (no API change); and search upwards for matches never visited with Next, with one forward pass from the first row to the current match (design D5 of `improve-table-search`).
- **Change:** `add-archive-browsing-core`, `improve-table-search`
- **Applies to:** all web apps

### Long texts are shortened

- **Web app:** a cell shows at most 4096 characters, followed by "…"; the search looks only at these first 4096 characters.
- **Desktop:** shows the cell's full text, and the search looks at the full text.
- **Reason:** a page of 100 rows must stay small enough for the browser, also with long texts (CLOB).
- **Suggested follow-up:** link a shortened cell to its full text, which the content endpoint already serves.
- **Change:** `add-archive-browsing-core`
- **Applies to:** all web apps

### A cell's text can be copied

- **Web app:** Ctrl+C (Cmd+C on macOS) copies the focused cell's text as the cell shows it: a shortened text with its "…", a large object as its size, an empty cell as nothing. Text selected with the mouse is copied as selected. The search match's row is highlighted, not selected, so it does not change what is copied.
- **Desktop:** the records table cannot copy a cell; a value cut off by its column's width can only be read by widening the column.
- **Reason:** a cell's text is often cut off by its column's width, and copying it is the usual way to use it elsewhere.
- **Change:** `improve-table-search`
- **Applies to:** all web apps

### Large objects are downloaded, not opened

- **Web app:** a large-object cell shows its size and a download link; the file is saved, never shown in the browser, and named `t{table}-r{row}-c{column}.bin` whatever its type.
- **Desktop:** clicking a binary large-object cell writes it to a temporary file with an extension matching its detected type and opens it with the system's default program.
- **Reason:** archive content is arbitrary and comes from the app's own address, so the browser must never interpret it (security). A browser cannot start a local program either.
- **Suggested follow-up:** name the file with an extension from its detected type (Tika or the column's MIME type), still as a download.
- **Change:** `add-archive-browsing-core`
- **Applies to:** all web apps

### Content outside the archive is never opened

- **Web app:** a cell that points outside the archive by URL (`dlurlpathonly`) is shown empty; its URL is never opened, also not for a download or a search.
- **Desktop:** follows such a URL and reads its content.
- **Reason:** an archive could make the app open `file://server/share/…` (on Windows this can send the user's credentials to that server) or send requests to hosts it chooses (security).
- **Change:** `add-local-file-chooser`
- **Applies to:** all web apps

### The LOB folder is shown as stored

- **Web app:** the archive metadata page and the column page show the LOB folder exactly as the archive stores it, e.g. with `file://` and the server name.
- **Desktop:** the archive metadata page shows only the path part, which drops the scheme and server of an absolute location; the column page shows the full value.
- **Reason:** the full value shows where the large objects actually are, and both pages show it the same way.
- **Change:** `archive-database-metadata`
- **Applies to:** all web apps

### Roles are listed

- **Web app:** the structure tree shows "Roles (n)" between users and privileges; it opens a table with each role's name, admin and description.
- **Desktop:** shows users and privileges, but no roles.
- **Reason:** privileges are often granted to roles (in the Oracle sample `sfdboe.siard`, 16 of 25 go to the roles `PM` and `BI`). Without a roles list, such a receiver cannot be recognised as a role.
- **Change:** `archive-users-roles-privileges`
- **Applies to:** all web apps

### Filtering lists of metadata matches every word

- **Web app:** in the lists of users, roles, privileges, types, attributes, routines, parameters, schemas, tables, views and the columns of a table or view, the filter splits the input at spaces and keeps a row when every word appears in one of its columns, ignoring case (`pm references` keeps the one `REFERENCES` privilege granted to `PM`).
- **Desktop:** keeps a row when one column contains the whole input, ignoring case (`pm references` finds nothing). For a single word both behave alike.
- **Reason:** the web app uses the data grid's built-in quick filter, which narrows results better and needs no custom code.
- **Change:** `archive-users-roles-privileges`, extended to types and routines by `archive-routines-types`, to tables and views by `archive-schema-overviews` and to schemas and table columns by `archive-tree-like-desktop`
- **Applies to:** all web apps

### Types and routines list their attributes and parameters the same way

- **Web app:** in the structure tree, a type lists its attributes under an "Attributes (n)" node and a routine its parameters under a "Parameters (n)" node; each node opens its type's or routine's page.
- **Desktop:** lists a type's attributes directly under the type, but a routine's parameters under a "Parameters (n)" node.
- **Reason:** types and routines look the same in the tree, and the number of attributes is visible without opening the type.
- **Change:** `archive-routines-types`
- **Applies to:** all web apps

### Empty nodes are not shown

- **Web app:** the structure tree leaves out "Attributes (n)", "Parameters (n)", "Columns (n)" and "Records (n)" when n is 0; a type, routine, table or view without any such node cannot be expanded.
- **Desktop:** shows "Parameters (0)", "Columns (0)" and "Records (0)"; it has no "Attributes (n)" node, as a type lists its attributes directly.
- **Reason:** an empty node leads nowhere; the object's page already shows the empty table.
- **Change:** `archive-routines-types` (attributes and parameters), extended to columns and records by `archive-tree-like-desktop`
- **Applies to:** all web apps

### A table lists its columns before its records

- **Web app:** below a table, the structure tree shows "Columns (n)" before "Records (n)".
- **Desktop:** shows "Records (n)" before "Columns (n)".
- **Reason:** the order of the table page, which shows the table's fields and columns; the records are one step further.
- **Change:** `archive-tree-like-desktop`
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

### The tree's top node shows the database name

- **Web app:** the top node of the structure tree shows the database name from the archive's metadata, e.g. "Sample Database". The file name, e.g. `sample.siard`, is the tree's title above it; a long name wraps over several lines, so it stays visible as a whole without scrolling, even at 360 px.
- **Desktop:** shows the archive's file name as the top node, in one line. A long name makes the tree scroll sideways and is cut with "…"; hovering does not show the whole name.
- **Reason:** the node stands for the archived database and opens its metadata; the database name stays the same when the file is renamed. An archive whose metadata holds a placeholder shows that placeholder (`sfdboe.siard`: "(...)"). The title keeps the file name in view, as the desktop did; it wraps like the tree's other entries.
- **Change:** `archive-tree-like-desktop` (the database name above the tree since the first archive pages); the file name as the tree's title: `edit-metadata-page-navigation`
- **Applies to:** all web apps

### "Schemas (n)" opens a schemas overview

- **Web app:** selecting "Schemas (n)" in the structure tree opens a list of the schemas with their description and their numbers of types, tables, routines and views.
- **Desktop:** selecting "Schemas (n)" opens the archive metadata again, as the database node does.
- **Reason:** like every other "… (n)" node, it then lists what it contains, and two nodes do not open the same page.
- **Change:** `archive-tree-like-desktop`
- **Applies to:** all web apps

### The types overview shows the number of attributes

- **Web app:** the types overview has a last column "Attributes" with each type's number of attributes.
- **Desktop:** the types overview has no such column.
- **Reason:** consistent with the routines overview's number of parameters, and the count is useful without opening each type.
- **Change:** `archive-schema-overviews`
- **Applies to:** all web apps

### A detail page's heading names its kind and the object

- **Web app:** the heading of a schema, table, view, column, type, attribute, routine or parameter page shows the kind as a small caption above the object's name ("Table" above "TSIMPLE"); the records page shows "Records" above its table's name. The fields below do not repeat the name.
- **Desktop:** the pane title shows only the kind ("Table", "Records"); the name appears in the form's first field.
- **Reason:** the heading alone tells which object is shown, without reading the fields, and a screen reader reads kind and name as one heading ("Table TSIMPLE"). A name field as well would only repeat the heading.
- **Change:** `archive-schema-overviews` (the name as heading since the first archive pages; the name field left out by a fix to `archive-tree-like-desktop`)
- **Applies to:** all web apps

### Read-only archive files can be opened

- **Web app:** opens an archive file the user may only read, and shows it like any other. Editing it offers only Save as: Save is disabled with the reason "The file cannot be written. Use Save as."
- **Desktop:** cannot open such a file: it shows the general "Unexpected error" dialog, because it opens every archive for writing.
- **Reason:** browsing only reads the file, so read permission is enough, for example for an archive on a read-only share or one protected against changes on purpose.
- **Change:** `add-archive-browsing-core` (opening read-only), extended by `edit-archive-metadata` (Save as instead of Save)
- **Applies to:** all web apps

## Archive Editing

### Unsaved changes are kept per archive and saved on request

- **Web app:** all changes to an archive's metadata form one draft, kept while moving between pages. Changed values are only written when the user chooses Save, which first asks before overwriting the file. A dialog asks only when leaving the archive with unsaved changes: with Close, the app's links, or the browser's back and forward buttons. Every way of leaving the archive page inside the app closes the archive, like the desktop's Home; closing or reloading the browser tab does not.
- **Desktop:** each page has its own Apply and Discard, and a dialog asks on every page change with unapplied changes. Leaving the archive with Home drops unapplied changes without asking; changes applied with Apply are written into the file in place, also without asking.
- **Reason:** fewer dialogs, and the file is never overwritten without asking.
- **Change:** `edit-archive-metadata`; back and forward, and closing on every way of leaving: `edit-metadata-page-navigation`
- **Applies to:** all web apps (the dialog when leaving: local app)

### Save as writes a new file

- **Web app:** Save as writes the archive with the changes to a new file chosen by the user and opens it; the original file is only read.
- **Desktop:** the archive browser offers no Save as.
- **Reason:** the original file stays untouched, which also avoids the risk of a damaged file when saving in place.
- **Change:** `edit-archive-metadata`
- **Applies to:** local app

### SIARD 1.0 archives are read-only

- **Web app:** a SIARD 1.0 archive is shown with a note that it cannot be edited, and without editable fields.
- **Desktop:** lets the user edit it; saving produces a file with SIARD 2.2 metadata and SIARD 1.0 tables.
- **Reason:** such a mixed file is not a valid archive.
- **Suggested follow-up:** convert SIARD 1.0 archives on Save as (follow-up 1 of `edit-archive-metadata`).
- **Change:** `edit-archive-metadata`
- **Applies to:** all web apps

### Saving a SIARD 2.1 archive names the upgrade

- **Web app:** the overwrite dialog of a SIARD 2.1 archive says that saving upgrades the file to SIARD 2.2 and suggests Save as to keep the original.
- **Desktop:** upgrades the file to SIARD 2.2 on save without asking.
- **Reason:** the user decides whether the file changes its format.
- **Change:** `edit-archive-metadata`
- **Applies to:** all web apps

### Changed fields are marked and counted

- **Web app:** a changed field has an accent border and a dot after its label; the structure tree shows the dot on the changed page's node and on all nodes above it. The button row shows the number of changed fields ("Changed fields: 2") next to Discard, Save as and Save.
- **Desktop:** does not mark changed fields and shows no count; it only shows Apply and Discard while the current page has changes.
- **Reason:** the draft spans pages, so its changes must be visible across them.
- **Change:** `edit-archive-metadata`
- **Applies to:** all web apps

### A save notices a file changed meanwhile

- **Web app:** when the file changed since the archive was loaded, for example by a save in another tab, Save is refused with a dialog offering Cancel, Discard and reload, and Save as.
- **Desktop:** the last save wins and overwrites the other one.
- **Reason:** no edits are lost without notice.
- **Change:** `edit-archive-metadata`
- **Applies to:** all web apps

### Save explains why it is disabled

- **Web app:** a disabled Save or Save as stays reachable by keyboard and shows its reason on hover and on keyboard focus: "Fill in all mandatory fields." while a mandatory field is empty (Save and Save as), "The file cannot be written. Use Save as." when the app may not write the file (Save only).
- **Desktop:** has no disabled save with a reason; an empty mandatory field shows its error only after Apply.
- **Reason:** the user sees why saving is not possible before trying, also with the keyboard or a screen reader.
- **Change:** `edit-archive-metadata`
- **Applies to:** all web apps

### Saving is shown until it ends

- **Web app:** while Save or Save as runs, a "Saving…" dialog with a progress indicator covers the page; it cannot be closed or cancelled. Save as copies the whole archive file and can take minutes for a large archive.
- **Desktop:** has no Save as. Saving with Home shows no indicator.
- **Reason:** the user sees that the app is still working and cannot change the draft while it is being written.
- **Change:** `edit-archive-metadata`
- **Applies to:** all web apps (Save as: local app)

### Save errors name their cause

- **Web app:** a failed save shows an error dialog in the interface language that names the cause: the file is read-only, in use by another program, missing, or the disk is full; any other error shows the system's message. When the file could not be reopened after a failed write, the dialog also warns that the file may be damaged, and the page then lists all unsaved changes for copying.
- **Desktop:** a failed save shows the general "Unexpected error" dialog without a cause.
- **Reason:** the user can fix the cause (free space, close the other program, use Save as) and keeps the unsaved texts.
- **Change:** `edit-archive-metadata`
- **Applies to:** all web apps

## Metadata Search

### Each value is found once, on its own page

- **Web app:** a value is a hit only on the page of the object it belongs to (database, schema, table, view, column, type, attribute, routine or parameter), with the fields that page shows; group pages ("Tables (n)", ...) and "Records (n)" are never hits.
- **Desktop:** tests every form field of every tree node, so a schema's name is also a hit on each of its group nodes and a table's name on its "Columns (n)" and "Records (n)" nodes (on `sample.siard`, `SampleSchema` gives 10 hits instead of 6, `tsimple` 3 instead of 1).
- **Reason:** no duplicate hits, and a hit always opens a page that shows the matched value.
- **Change:** `add-metadata-search`
- **Applies to:** all web apps

### Hits are in tree order

- **Web app:** hits are listed in the order of the fully expanded structure tree.
- **Desktop:** lists them in no fixed order (grouped in a `HashMap`).
- **Reason:** a predictable list, and "Show more" continues it without repeating or skipping hits.
- **Change:** `add-metadata-search`
- **Applies to:** all web apps

### A hit shows the page title, the matched fields and the parent objects

- **Web app:** a hit shows in bold the page title (e.g. `Table TSIMPLE`, `SIARD file` for the database) and the number of matched fields in parentheses, then each matched field's label as a small tag, and below, small and grey, the parent objects (`SampleSchema › TSIMPLE`); long lines wrap.
- **Desktop:** shows the number of matches and the full tree path (`SIARD > Schemas (1) > SampleSchema > Tables (2) > TSIMPLE`), which scrolls sideways when it is long.
- **Reason:** readable without scrolling sideways, and the user sees what matched.
- **Change:** `add-metadata-search`
- **Applies to:** all web apps

### Search button and dialog follow the web app's layout

- **Web app:** "Search in metadata" is an outlined button like the archive page's Close, at the right of the page title, which wraps below the title in a narrow window. In the dialog the Search button sits next to the field and Enter searches; the dialog closes with the × at the top right, Escape or a click outside, and has no bottom button row.
- **Desktop:** a borderless icon-and-text button at the right of the title. In the dialog Search is in the bottom button row next to a close button, Enter does nothing, and the × is at the top right.
- **Reason:** the web app's secondary actions are outlined buttons and its windows can be as narrow as 360 px; Search next to the field works like the records search, which leaves the bottom row with only a close button that the × already provides.
- **Change:** `add-metadata-search`
- **Applies to:** all web apps

### Search hits come 100 at a time

- **Web app:** the dialog shows the first 100 hits and loads 100 more with "Show more" at the end of the list.
- **Desktop:** shows all hits at once.
- **Reason:** the response and the list stay small on large archives.
- **Change:** `add-metadata-search`
- **Applies to:** all web apps

### The search uses this window's unsaved changes

- **Web app:** the search sends this window's unsaved changes with each request, so drafted values are found instead of the saved ones. A save from another window while the dialog is open can make later "Show more" results repeat or skip hits; a new search fixes it.
- **Desktop:** searches its in-memory model, which holds the unsaved edits; it has a single window.
- **Reason:** the unsaved changes live in the browser, so they travel with the request.
- **Change:** `add-metadata-search`
- **Applies to:** all web apps

## Local App

### The start page adapts to the window and the keyboard

- **Web app:** the start page rearranges for narrow windows, shows its hover feedback also for keyboard focus, and has no animation when the system asks for reduced motion.
- **Desktop:** a fixed layout, with feedback for the mouse only.
- **Reason:** a fixed layout would hide controls in small windows; keyboard and reduced-motion support improve accessibility.
- **Change:** `add-local-web-start-page`
- **Applies to:** local app

### Connections are saved by name, separately from the desktop's

- **Web app:** keeps any number of saved connections in its own store, each under a name the user gives when saving; a saved connection can be changed and saved again, or deleted. Passwords are not stored.
- **Desktop:** automatically keeps the last 3 connections used as recent connections, in Java Preferences. Passwords are not stored.
- **Reason:** named connections can be found again and managed, which a history of 3 cannot. The stores are separate because the web backend cannot use the desktop's JavaFX module, and the desktop app is retired once the web app reaches parity.
- **Change:** `connection-profile-management`
- **Applies to:** local app

### The chosen language is remembered

- **Web app:** the language chosen in the language menu is stored and used on every later start; until one is chosen, the browser's language is used, and English if it is not one of the four.
- **Desktop:** always starts in the system language, and English if it is not one of the four; a language chosen in the menu applies only until the app is closed.
- **Reason:** requested in issue #244.
- **Change:** `add-local-web-language-switcher`
- **Applies to:** local app

### Languages are named in their own language

- **Web app:** the language menu lists Deutsch, Français, Italiano and English, whatever the current language.
- **Desktop:** the names are translated into the current language, for example "Tedesco" for German in Italian.
- **Reason:** a user who switched to a language they cannot read still finds their own.
- **Change:** `add-local-web-language-switcher`
- **Applies to:** local app

### The language menu is a menu of its own

- **Web app:** the language menu is a separate button in the toolbar, next to Info; in narrow windows it shows only its icon.
- **Desktop:** the languages are a submenu of the main menu.
- **Reason:** decided for this change; the web toolbar has no main menu.
- **Change:** `add-local-web-language-switcher`
- **Applies to:** local app

### Each run writes its own log file

- **Web app:** every run writes its own file in the `logs` folder of the application-data folder, at most 10 MB plus one backup; at startup only the 20 newest runs' files are kept. The launch URL is never written to the file.
- **Desktop:** one rolling file `~/SIARD-Suite/siard-suite.log` for all runs, 50 MB per file and up to 10 files.
- **Reason:** two instances of the web app can run at the same time, and a shared file cannot be rotated on Windows while the other instance holds it open.
- **Change:** `add-local-web-log-file`
- **Applies to:** local app

### The log is shown in the app

- **Web app:** "View log files" in the app menu opens a page with the last 100 lines of the current run's file (a note says so), Refresh, Download and Show in file browser.
- **Desktop:** the menu item opens the log file's folder in the file browser.
- **Reason:** requested in issue #244, so users can see the log and send it to support without searching for the folder.
- **Change:** `add-local-web-log-file`
- **Applies to:** local app

## Archive Wizard

### Only one database preview at a time

- **Web app:** starting a database preview closes the agent's earlier one; a second browser window that still shows the earlier preview says that the connection to the database was closed.
- **Desktop:** one window, so only one preview exists anyway.
- **Reason:** each preview holds an open database connection and counts against the limit of 5 open archives; previews left behind by Back or a closed window would fill it.
- **Change:** `add-local-web-database-preview`
- **Applies to:** local app

### The password is entered again after going back from the preview

- **Web app:** Back from the preview step returns to the connection details with every value entered before except the password, which is empty.
- **Desktop:** Back returns to the connection form with the password still filled in.
- **Reason:** the password leaves the details page only in the request that starts the preview; it is not kept in the browser's history state or anywhere else.
- **Change:** `add-local-web-database-preview`
- **Applies to:** local app

### Connection errors name their cause

- **Web app:** a failed connection shows one of four messages on the preview step: wrong user name or password, unknown host, server not reachable, or another error. The agent tells these apart by exception type, SQLState and vendor error code. Back returns to the form.
- **Desktop:** shows a dialog and returns to the form. It recognises only a rejected MySQL login (by the message text), an unknown host and a refused connection; anything else, including a rejected login on other databases, gets the general "unexpected error" message.
- **Reason:** a rejected login is the most common mistake and is reported for every supported database; matching message texts would depend on the driver's language and version.
- **Change:** `add-local-web-database-preview`
- **Applies to:** local app

### Archiving options are a group of their own

- **Web app:** the metadata step has the groups "About the database", "Contact for questions" and "Archiving options"; the folder for large objects and "Archive views as tables" are in the last one.
- **Desktop:** both settings are under "Who has archived?".
- **Reason:** they say how the database is archived, not who archived it.
- **Change:** `add-archive-metadata-step`
- **Applies to:** local app

### The metadata step names its action

- **Web app:** the main button is "Archive database", next to "Save metadata only". A line in "Archiving options" says that the options only apply to "Archive database".
- **Desktop:** the buttons are Next and one that saves only the metadata; nothing says that the views checkbox has no effect on the second.
- **Reason:** the button starts the archiving, and the options would otherwise seem to apply to both.
- **Change:** `add-archive-metadata-step`
- **Applies to:** local app

### Missing mandatory metadata disables the actions

- **Web app:** "Archive database" and "Save metadata only" are disabled with the tooltip "Fill in all mandatory fields." until data owner and time of origin are filled in. A field left empty shows "Mandatory field".
- **Desktop:** both buttons can always be clicked; a click then shows a message at each missing field.
- **Reason:** the same behaviour as when editing an archive's metadata in the web app.
- **Change:** `add-archive-metadata-step`
- **Applies to:** local app

### The folder for large objects is next to the archive file, or chosen

- **Web app:** checking "Store large objects in a separate folder" is enough: the folder will be created next to the archive file. Another folder can be chosen with the file chooser, and its path is kept exactly as chosen. A hint says that a folder for this archive is created there, and what can be moved later.
- **Desktop:** a text field that expects a URI (`file:/…`) or a relative path starting with `../`. A plain absolute path and a path with spaces fail with an error, and the path is turned into lower case.
- **Reason:** choosing two places is confusing and usually not wanted, and an archive with its folder next to it can be moved. Another folder, for example on a network drive, exists when it is chosen and needs no special spelling; on a case-sensitive file system the lower-case path is a different folder.
- **Change:** `add-archive-metadata-step`
- **Applies to:** local app

### Help texts on the metadata step are shown as text, not in a tooltip

- **Web app:** a text below the contact details says that future users can reach the archivist this way, with e-mail and phone as examples. While large objects do not go into a separate folder, a text says that they are stored in the archive file.
- **Desktop:** the purpose of the contact details is in the tooltip of an info button, the examples are in the label. Large objects are also stored in the archive file without a folder, but nothing says so.
- **Reason:** a tooltip is easily missed and hard to reach by keyboard or touch, and leaving out an optional setting should have no unknown effect.
- **Change:** `add-archive-metadata-step`
- **Applies to:** local app

### Entered metadata is kept when going back to the preview

- **Web app:** Back from the metadata step to the preview keeps every entered value and option; Next shows them again. They are not used for a new preview and are gone after Cancel or a reload of the page.
- **Desktop:** builds the metadata page again on every visit and fills it from the archive, so the entered values are lost without a warning.
- **Reason:** the preview is where the user looks something up while describing the database, and the browser's back button is easily pressed by accident.
- **Change:** `add-archive-metadata-step`
- **Applies to:** local app

### Entered metadata is listed when the preview was closed

- **Web app:** the agent closes the preview and its database connection after 30 minutes without a request, or when another window starts a preview. The metadata step then lists the entered values for copying, and Back leads to the connection details.
- **Desktop:** keeps its connection until the user leaves the workflow; it has no idle timeout.
- **Reason:** an unattended browser window would otherwise keep a connection to the user's database open without limit.
- **Change:** `add-archive-metadata-step`
- **Applies to:** local app

### Archiving names the table being read

- **Web app:** the "Archiving" step says what is being done, for example "Archiving public.orders", with a progress bar, the percentage and "3 of 12 tables".
- **Desktop:** shows a progress bar and that the structure or the records are being read. The tables are listed only when all are finished.
- **Reason:** archiving can take hours, and the user should see how much is left.
- **Change:** `add-archive-run`
- **Applies to:** local app

### A cancelled or failed archiving leaves no file

- **Web app:** Cancel, a failure and closing the app delete everything the run wrote. An archive that was to be replaced stays unchanged until the new one is complete.
- **Desktop:** deletes an existing file of that name first and then writes into the chosen file, so a cancelled or failed archiving can leave an incomplete file, and the earlier archive is lost.
- **Reason:** an incomplete archive looks like a complete one.
- **Change:** `add-archive-run`
- **Applies to:** local app

### A failed archiving names its cause and leads back to the metadata

- **Web app:** the page names one of six causes, for example a full disk or a lost connection, and the table being archived. Its main action is "Back to metadata", which shows the entered values again.
- **Desktop:** shows "Sorry, something went wrong. Please try again." with an error dialog, and only Home; the entered values are lost.
- **Reason:** the user can often remove the cause and try again without entering everything a second time.
- **Change:** `add-archive-run`
- **Applies to:** local app

### Large objects get a folder named after the archive file

- **Web app:** the large objects of `mydb.siard` go into a folder `mydb_lobs`, next to the archive file or in the chosen folder. If it exists already, the app asks whether to replace it with everything in it. Upper and lower case are kept.
- **Desktop:** writes directly into the folder the user typed, in lower case, and overwrites the files of an earlier archive there without asking.
- **Reason:** every archive names its files the same (`record0.bin`), so two archives in one folder would destroy each other's large objects.
- **Change:** `add-archive-run`
- **Applies to:** local app

### Saving only the metadata shows a result

- **Web app:** "Save metadata only" shows where the file was saved, with "Show in file browser", "Open archive" and "Back to metadata".
- **Desktop:** saves the file and stays on the metadata page.
- **Reason:** the user sees that it worked and where the file is.
- **Change:** `add-archive-run`
- **Applies to:** local app

### The result page opens the archive

- **Web app:** the button is called "Open archive" and opens the file like Open on the start page, so it is in the recently opened files.
- **Desktop:** the button is called "View archive".
- **Reason:** the web app uses one word for opening an archive.
- **Change:** `add-archive-run`
- **Applies to:** local app

### The database connection is closed after archiving

- **Web app:** after a successful archiving the connection is closed, and another archive needs a new one. It stays open after a cancel, after "Save metadata only" and after most failures.
- **Desktop:** keeps the connection open until the user leaves the workflow.
- **Reason:** the work is done, and an open browser window would otherwise keep the connection to the database.
- **Change:** `add-archive-run`
- **Applies to:** local app

### Archiving goes on when its page is left

- **Web app:** the user can go to other pages during an archiving. The header shows its progress and then its result, and leads back to its page. Closing or reloading a browser window makes the browser ask first; once the last window has been closed for a while, the archiving is cancelled and its files are deleted.
- **Desktop:** the archiving page can only be left with Cancel, which ends the archiving. Closing the window ends the program at once, without asking.
- **Reason:** a large database takes long, and other archives can be looked at meanwhile. A browser window is closed more easily than a program.
- **Change:** `add-archive-run`
- **Applies to:** local app

### Only one archiving at a time

- **Web app:** during an archiving, Archive on the start page is disabled with a tooltip, the steps of the archive workflow show a message with a link to the progress, and Connect is disabled. This also applies to other browser windows.
- **Desktop:** the archiving page cannot be left without ending the archiving, so a second one cannot be started in the same program.
- **Reason:** the web app's other pages stay usable, so it has to say why another archiving cannot start yet.
- **Change:** `add-archive-run`
- **Applies to:** local app

## Table Export

The folder layout per schema and table, the escaped pages, external large objects by name only and the stop before overwriting a file are not differences: since `add-html-table-export` the desktop exports the same way, through the same siard-api code.

### The export shows its progress and can be cancelled

- **Web app:** the export dialog shows the current table, "n of m tables" and a progress bar, with Cancel; Cancel, a failure or closing the app deletes every file the export wrote.
- **Desktop:** the export runs on the window's thread, without progress or Cancel, and the window does not respond until it ends.
- **Reason:** the export runs in the agent while the browser only shows it; a large table takes minutes, and a cancelled export must not leave a half-written page.
- **Change:** `add-html-table-export`
- **Applies to:** local app

### Export waits for unsaved changes

- **Web app:** Export on the archive page is disabled, with a tooltip, while the archive has unsaved metadata changes.
- **Desktop:** Export is always enabled; changes applied with Apply are already in the file, and unapplied ones on the current page are dropped when leaving it.
- **Reason:** the web app's draft lives in the browser and the agent exports the archive without it, so the pages would silently lack the changes the user sees.
- **Change:** `add-html-table-export`
- **Applies to:** local app

### Export from the start page opens an archive page first

- **Web app:** Export on the start page goes to an "Export SIARD archive" page that opens an archive like Open, then shows the archive page with the export dialog.
- **Desktop:** Export on the start page asks for the archive in a file dialog and then shows the table selection.
- **Reason:** the browser has no native file dialog for the agent's files; the page reuses Open's chooser, and the archive page keeps the archive open for the export.
- **Change:** `add-html-table-export`
- **Applies to:** local app

## Bug Fixes

Desktop behaviour the web apps do not copy because it is a bug, not a decision.

### A missing cardinality is shown empty

- **Web app:** shows an empty cardinality for an attribute or parameter that is not an array, everywhere.
- **Desktop:** shows it empty in the attribute page and in the attributes and parameters tables, but `-1` (siard-api's "not set") on the parameter page, which uses a different converter (`ParameterOverviewForm`).
- **Reason:** `-1` is an internal value, not a cardinality.
- **Change:** `archive-routines-types`
- **Applies to:** all web apps

### A view's original query and a routine's source are read-only

- **Web app:** shows a view's original query and a routine's source as read-only; the view's query and the routine's body stay editable.
- **Desktop:** offers them as editable, but saving fails with the generic field error, because siard-api refuses to change them in an existing archive.
- **Reason:** the desktop offers an edit it cannot save.
- **Change:** `edit-archive-metadata`
- **Applies to:** all web apps

### Matching ignores case also for non-ASCII letters

- **Web app:** the metadata search ignores case for all letters: `änderung` finds `ÄNDERUNG`.
- **Desktop:** ignores case only for ASCII letters (`CASE_INSENSITIVE` without `UNICODE_CASE`), so `änderung` does not find `ÄNDERUNG`.
- **Reason:** archive metadata is in German, French and Italian, and the desktop's ASCII-only matching (`MetaSearchTerm`) is an oversight, not a decision.
- **Change:** `add-metadata-search`
- **Applies to:** all web apps
