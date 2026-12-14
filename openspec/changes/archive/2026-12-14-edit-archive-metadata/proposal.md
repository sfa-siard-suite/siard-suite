# Proposal

## Why

The local web app can only browse an archive. The desktop app, its reference, also lets the user
correct descriptive metadata (database name, descriptions, data owner, ...). The desktop way has two
problems that the web app should not copy:

- **Saving always overwrites:** it writes into the opened file without asking, and offers no way to
  save to a new file.
- **Silent version upgrade:** a SIARD 1.0 or 2.1 file is silently turned into SIARD 2.2 on save. For
  1.0 files this rewrites only the metadata and leaves the table data in 1.0, which probably makes the
  file invalid.

## What Changes

- **Editable fields:** the shared archive views make the same metadata fields editable as the desktop
  app does, when the host app enables editing; the local app enables it.
  - Database: name, description, data owner, data origin timespan, archiver, archiver contact. Name,
    data owner and data origin timespan are mandatory, as in the desktop app.
  - Descriptions of schemas, tables, views, columns, types, attributes, routines and parameters.
  - A view's query, a routine's body and a column's MIME type. A view's original query and a routine's
    source stay read-only: the desktop app offers them, but siard-api refuses to save them.
  - The archival date and every other field stay read-only.
- **Field look:** like the desktop app, an editable field has a white background and a read-only one
  the light background. A changed field additionally gets an accent border and a "changed" dot next to
  its label; the same dot marks the changed page and its parent entries in the structure tree.
- **One draft per open archive:** it is kept in the browser only. Moving between pages keeps the draft
  and asks nothing.
- **Draft actions:** while there are changes, the page's bottom button row shows the number of
  changed fields and Discard, Save as and Save, right-aligned after Close, with Save last.
- **Save:** asks before overwriting the file. For a SIARD 2.1 file, the question also says that the
  file becomes SIARD 2.2 and suggests Save as when in doubt.
- **Save as:** the local app writes the changes to a new file chosen in the file chooser. The original
  file is only read. The app then shows the new file.
- **SIARD 1.0 archives:** read-only, with a note explaining why.
- **Saving dialog:** while a Save or Save as runs, a "Saving…" dialog blocks the page; it cannot be
  closed or cancelled.
- **Conflicts:** the backend saves only when the file is unchanged since the archive was loaded.
  Otherwise it answers 409, and the app opens a dialog where the user chooses how to handle the
  conflict.
  - After Save, the dialog offers Cancel, Discard and reload, and Save as.
  - After an initial Save as, the dialog explains that the new file is made from the current content
    with the user's changes applied, and offers Cancel, Discard and reload, and Continue.
- **Leaving with unsaved changes:** Close and the app's own links ask Stay, Discard, Save as or Save.
  Closing or reloading the browser tab shows the browser's own warning. The browser's back and
  forward navigation is not intercepted in this change (follow-up).
- **Save errors name their cause:** a failed save tells the user why: the file is read-only, open in
  another program, the disk is full, the file was moved or deleted, or the system's error text.
- **Safe exit and safe Save as:** closing the window during a save no longer cuts it off; the agent
  waits for the save to end. Save as writes to a `.part` file first, so the chosen name never holds a
  half-written file.
- **Opened file can change:** the archive file opened in place is no longer guaranteed to stay
  unchanged. Save changes it, after the user confirms.

## Capabilities

### New Capabilities

- `archive-metadata-editing`: editing an open archive's descriptive metadata in the shared archive
  views and API. Covers the editable fields and their look, the per-archive draft, saving in place
  with the overwrite and version confirmations, the read-only rule for SIARD 1.0, and the conflict
  check at save time.

### Modified Capabilities

- `archive-browsing`: the database metadata view is read-only only when the host app does not enable
  editing.
- `local-web-agent`: the agent does not exit, nor shut down, while a save is running.
- `local-web-archive-inspection`: an opened file may be changed by Save. Save as writes a new file
  and tells when the file changed since it was loaded.
  Closing or leaving an archive with unsaved changes asks the user. The browser warns before a tab
  with unsaved changes is closed.

## Impact

- **siard-web/backend-core:**
  - The archive metadata response gets `formatEditable`, `fileWritable` and `revision`.
  - New save endpoint.
  - The registry closes the read-only instance to write and reopens it after saving.
  - OpenAPI description updated.
- **siard-web/local backend:** new Save as endpoint; the new file is added to the recent files.
- **siard-web/frontend-shared:**
  - Metadata fields become editable form fields.
  - Draft state, change markers in the structure tree, the action bar and the dialogs.
  - i18n texts in de, fr, it and en.
- **siard-web/local frontend:**
  - The inspect page enables editing, wires Save as to the file chooser and guards leaving the page.
  - Playwright tests.
- **Documentation:** `docs/sad/web-app-differences-from-desktop.md` gets the deviations from the
  desktop app.
- **siard-api:** used through `openReadOnly`, `open`, setters, `saveMetaData` and `close`. One fix: the
  upgrade of a 2.1 archive on save also writes the 2.2 `metadata.xsd` and `table.xsd` into the header,
  which also fixes the desktop app's save of 2.1 archives.
- **New dependencies:** none.
