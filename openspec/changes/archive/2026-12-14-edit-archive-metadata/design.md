# Design

## Context

See proposal.md for the motivation and specs/ for the behaviour.

- **Backend:**
  - The registry (`backend-core`, `ArchiveRegistry`) opens every archive with
    `ArchiveImpl.openReadOnly` and serialises the requests on one archive with a per-archive lock.
  - An archive that is not addressed for 30 minutes is closed (idle eviction).
  - `ArchiveDto` already carries the SIARD `version`.
- **siard-api:**
  - It can write metadata into an archive opened with `open(file)`: setters, then `saveMetaData()`,
    then `close()`. That is what the desktop app does (`ArchiveHandler.save`).
  - It converts the metadata of a SIARD 1.0 archive in memory, but writes only the metadata as 2.2. The
    table data stays 1.0, so a saved 1.0 file is probably invalid. That is why 1.0 is read-only here.
  - A 2.1 archive is upgraded by swapping the version folder; this change's spike checks the result.
- **Frontend:**
  - `MetadataField` (`frontend-shared`) renders every value with a white background
    (`background.paper`). The desktop app shows a read-only field on `#f5f7fa` and an editable one
    white (`root.css` `.rendered-field`, `.rendered-field:readonly`).
  - The local frontend uses `BrowserRouter` with `<Routes>`. `useBlocker`, which can stop in-app
    navigation, needs a data router.
- **Desktop reference:**
  - Editable fields are the `ReadWriteStringProperty` uses in
    `siard-suite-app/.../archive/browser/forms/*Form.java`.
  - Name, data owner and data origin timespan are mandatory (`IS_NOT_EMPTY_VALIDATOR`, label suffix
    `*`, message "Mandatory field").

## Goals / Non-Goals

**Goals:**

- **Shared parts:** editing lives in `backend-core` and `frontend-shared`, so a later remote app can
  enable it.
- **Save as:** local only, because it needs a path on the user's computer.
- **No unasked change:** no change to an archive file without an explicit confirmation, and no lost
  edits through a concurrent save.

**Non-Goals:**

- Converting SIARD 1.0 archives (follow-up 1).
- Saving through a temporary copy (idea 2).
- Listing the changes in the overwrite dialog (idea 3).
- Tabs warning each other (idea 4).
- Editing users, roles, privileges or any field the desktop app does not edit.
- Keeping the draft over a reload or tab close.
- Enabling editing in the remote app.

## Decisions

### D1 Editing is a capability the host app switches on

- `ArchiveBrowser` gets an `editing` option, an optional `saveAs` and an optional `renderActions`:
  - `saveAs` (`SaveAsTarget`) is how the host saves to another file: `choose()` asks for the
    target (the local chooser), `save(target, request)` calls the host's own endpoint and resolves
    with the new archive id, and `onSaved(id)` continues with the new archive.
  - The shared views run the whole Save and Save as sequence with all its dialogs (D10): the host only
    supplies the target and the endpoint. So every save dialog lives in one place, the remote app can
    reuse them, and Discard and reload stays with the draft.
  - `renderActions(actions, controls)` renders the host's button row below the browser: `actions` holds
    the count and Discard, Save as and Save while there are changes (D13), and `controls` (count,
    lost state, `discard`, `save`, `saveAs`, the latter two resolving to whether they saved) serve the
    host's own dialogs, such as the leave dialog (D8).
- Without the option, the views stay exactly as today, so the existing browse requirements and tests
  hold unchanged.
- Why: the remote app (change `add-remote-web-app-setup`) will also allow editing, but not yet:
  what Save overwrites there and how Save as chooses its target (no local file chooser) are still
  open. The switch lets each app enable editing when its saving works; `saveAs` lets each app
  supply its own target, and `frontend-shared` stays independent of the local chooser (module
  boundary).
- Alternative: editing always on in the shared views. Rejected, because the remote app would offer
  editing before it can save, and the read-only browse requirements would no longer hold for it.

### D2 One draft per archive, in the browser

- A React context above the pages keeps one draft per archive: a map from object path and field to
  the loaded value and the current value.
- A field whose current value equals the loaded value again is not a change.
- The loaded value is kept so that "changed back" needs no request, and so that idea 3 (showing the
  fields others changed) can build on it.
- Why not on the backend: the user does not want it, and the browser warning covers a tab close.
- Desktop deviation: the desktop app applies changes per page (Apply/Discard) and asks on every page
  change. That is recorded in the differences doc.

### D3 Changes name their object by the API path

- A change is `{path, field, value}`. `path` is the browse API's path below
  `/api/archives/{archiveId}`, for example `/schemas/0/tables/0/columns/2`, or empty for the database.
- The backend has a fixed table of the editable fields per path kind, matching the spec, and answers
  422 for anything else.
- Columns, attributes and parameters have no path of their own in the browse API; their changes extend
  the parent's path the same way: `/schemas/0/views/1/columns/0`, `/schemas/0/types/2/attributes/0`,
  `/schemas/0/routines/1/parameters/0`. Indexes are zero-based, as in the other paths.
- A value is required; an empty value is written as empty text, as the desktop's text fields do. A
  blank mandatory field (database name, data owner, data origin timespan) is 422.
- A view's original query and a routine's source are read-only. siard-api's `setQueryOriginal` and
  `setSource` throw unless the archive is newly created. The desktop app offers both fields, but saving
  them fails with its generic field error, so the web app does not offer them (a bug fix, see
  Deviations).
- Why: the frontend already knows these paths from its routes; no new identifiers are needed, and
  index paths are stable because metadata editing never adds or removes objects.

### D4 Revision = file size and last-modified time

- `revision` is an opaque string built from the file's size and last-modified time in milliseconds.
- It is read when the archive is registered and after every save, and checked under the archive's
  lock at save time.
- The draft keeps with each change the revision its loaded value came from, and a save sends the
  oldest. A reload of the archive while the draft has changes, for example when the tab gets the focus
  again, can bring a newer revision; sending that one would overwrite another tab's save unnoticed.
- Alternative: a content hash. Rejected, because hashing a multi-GB archive on every load and save is
  too slow.
- The weakness is in Risks.

### D5 Save in place under the archive's lock

- The archive stays open read-only all the time; editing happens only in the browser's draft (D2).
  Only while a save request runs does the backend switch to writing, under the archive's lock
  (`backend-core`), which makes other requests on the archive wait:

  1. Check the revision (409) and the changes (422).
  2. Close the row cursors (the open positions for paging a table's records) and the read-only
     instance.
  3. `open(file)` writable, apply the setters, `close()`, which saves the metadata.
  4. Reopen read-only and store the new revision.

- **Writing fails:** the registry still reopens the file read-only and answers 500. The page keeps the
  draft (fields, dots, actions), so the user can retry Save, use Save as or Discard.
- **Reopening fails too** (for example a write broken off halfway by a full disk or a removed drive,
  leaving the file damaged): the registry closes the archive and answers 500 with the problem type
  `urn:siard-suite:archive-not-reopened`. The page then shows the lost-archive view (D16). Idea 2
  avoids the damage itself.
- Closing the read-only instance first is required on Windows, where an open file cannot be written
  through a second handle.
- Before closing the read-only instance, the registry opens the file for writing once and closes it
  again. A file that another program holds without sharing write access (Windows) is then reported as
  `in-use` while the archive stays open, instead of failing after the read-only instance is gone, which
  would also make the reopen fail.
- The write step is its own bean (`MetadataWriter`), so tests can make it fail.
- The same code serves the save-as copy (D6).

### D6 Save as in the local backend

`POST /api/archive-files/{archiveId}/save-as` (local backend), under the source's lock. It is not
under `/api/archives`, whose paths in the local app must equal the core's (archive-browsing,
"App description carries the shared API"); it sits next to `POST /api/archive-files`, which opens a
local file. The registry's `saveAs` does the work, so it runs under the archive's lock like Save.

1. Validate the target: absolute and not a folder (400), not the source file (422), not another
   registered archive (409, problem type `urn:siard-suite:target-open`). Files are compared with
   `Files.isSameFile`, which follows the file system's own rules for names, such as case-insensitive
   names on Windows and usually on macOS.
2. `Files.copy` to `<target>.part`.
3. Apply the changes as in D5 to the `.part` file.
4. Open the `.part` file read-only once to check that it is a readable archive, so a broken copy
   never replaces an existing target. Then rename the `.part` file to the target. If the target exists (the user agreed to replace it in
   the chooser), it is replaced (`REPLACE_EXISTING`); where the file system allows it, in one step
   (`ATOMIC_MOVE`), so the target is always either the old file or the complete new one.
5. Open the target in the source's place: the registry gives it a new entry and id, which do not
   count against the per-scope limit because the source leaves at the same time, and closes the
   source only after the target opened. If the target cannot be opened, the source stays open and
   the answer is 500 with a cause. This avoids a 429 after writing when the limit is reached, and a
   lost archive. Then add the target to the recent files.

- **Error** (the agent keeps running, e.g. a full disk or a write error): the `.part` file is
  deleted, and an existing target keeps its bytes.
- **Crash** (the agent process stops, e.g. killed or power loss): no cleanup runs, so the `.part`
  file stays. Its name marks it as incomplete, and the chosen file name never holds a half-written
  file.
- The `.part` step costs nothing extra, since Save as writes a copy anyway (unlike idea 2 for Save).
- The revision is checked as for Save (409, problem type `urn:siard-suite:archive-changed`), so an
  initial Save as on a changed file does not silently merge. With `acceptChangedFile: true` the check is
  skipped and the changes are applied to the current content. The app sets the flag after the user
  continues in the explanation dialog, and directly when Save as is chosen in the conflict dialog,
  whose text already explains the merge.
- The problem type tells a changed file apart from the other 409 (the target is another open
  archive).
- After Save as the app works on the new file, as editors usually do.
- Save as without changes copies the file unchanged, so a SIARD 2.1 copy stays 2.1: siard-api writes
  the metadata, and with it the 2.2 upgrade, only when a value changed. The app offers Save as only
  while the draft has changes; the copy of an edited 2.1 archive becomes 2.2, while the original
  stays 2.1, so it needs no upgrade warning.

### D7 Which archives are editable

- `formatEditable` is false when siard-api reports the archive as SIARD 1.0 (`getPreviousMetaDataVersion()`
  is `1.0`). The save endpoints answer 422 for it.
- 2.1 is editable, and its Save dialog warns about the upgrade to 2.2.
- Spike result (tasks 1.1, 1.2; throwaway test, copies of the fixtures, one table description
  changed, `close()`, reopened):
  - **2.1 (`sql2008_2_1.siard`):** reopens with `getVersion()` `2.2` and the new description; the rows
    of both tables equal the original's, and no `content/` entry changed. But `saveMetaData()` swaps
    `header/siardversion/2.1/` for `2.2/` and **deletes `header/metadata.xsd` without writing the 2.2
    one**, so the saved file has no `metadata.xsd`, unlike a real 2.2 archive (`sql2008.siard`).
    `header/table.xsd` keeps its 2.1 bytes (same size as 2.2's, different CRC). siard-api's
    `isValid()` still reports true, since it does not check the header schemas.
  - **1.0 (`sql1999.siard`):** reopens with `getVersion()` `2.2` and the new description, and siard-api
    reads its rows unchanged. The header is fully rewritten as 2.2 (new `metadata.xsd`, `table.xsd`,
    version folder; `metadata.xsl` removed), while the `content/` table files stay in their 1.0
    form. This confirms why 1.0 stays read-only until its tables are converted too.
  - Validator check (task 1.3, DBPTK 4.6.0): for the 2.1 file, the reports of the original and the
    saved file differ only in the SIARD version (2.1 → 2.2) and in one warning that disappeared, the
    missing description of `TESTSIMPLETABLE` that the spike added. All 22 errors are identical and
    were already in the fixture. Saving and upgrading introduced no validation problem, so 2.1 stays
    editable. DBPTK did not report the missing `metadata.xsd`. Caveat: the fixture is already invalid
    per DBPTK, so a valid 2.1 archive would be a stronger test. DBPTK does not support 1.0, so the 1.0
    file has no baseline; 1.0 stays read-only.
- Decision from the spike: the 2.1 upgrade in `ArchiveImpl.saveMetaData()` also writes the 2.2
  `header/metadata.xsd` and `header/table.xsd`, as the 1.0 upgrade and `create()` already do. A 2.2
  archive carries its schemas in the header; DBPTK not reporting their absence does not make the
  file complete. The fix is in siard-api, so the desktop app's save gets it too (a bug fix there, not
  a deviation).
- `fileWritable` comes from `Files.isWritable`. Save is disabled for a read-only file; Save as works.
- The names say what each flag is about: the archive's format, or the file on disk. A file that cannot
  be written is still editable (Save as), which plain `editable` and `writable` did not make clear.
- A disabled Save or Save as says why in a tooltip. Two reasons:
  - the file cannot be written;
  - a mandatory field is empty;

  The button is marked `aria-disabled="true"` and styled as disabled, but stays focusable and ignores
  activation. Its tooltip therefore shows on hover, on keyboard focus and on tap, and screen readers
  read it through `aria-describedby`. A truly `disabled` button gets neither hover nor focus events,
  so it could not show the reason.

### D8 Guarding Close and the app's own links

- Close and the app's links that leave the archive check the draft in their `onClick` and show the
  leave dialog when there are changes.
- The browser's back and forward navigation is not intercepted in this change. React Router can only
  stop it with `useBlocker`, which needs a data router (`createBrowserRouter`); the local frontend
  uses `BrowserRouter` with `<Routes>`. Follow-up 5 migrates the router and adds `useBlocker`.
- Alternative: migrate the router now. Deferred by decision, to keep this change smaller.

### D9 Look

- `MetadataField` gets a read-only variant (`background.default`, `#f5f7fa`, like the desktop's
  `.rendered-field:readonly`) and an editable one (white text input, field border).
- A changed field adds a 2 px border in `palette.primary.main` and a dot after the label, with the
  accessible name "changed".
- Multi-line fields (queries, source, body, descriptions) become multi-line inputs with the existing
  monospace and size limits for code.
- This also changes the existing read-only look, from white to `#f5f7fa`, to follow the desktop app.
- The accent border and dot are new compared to the desktop app.

### D10 Dialog sequence

- Save opens the overwrite dialog: Cancel, Save as, Overwrite, plus the 2.1 warning. It names the
  archive file by `fileName`, which `ArchiveDto` carries for this: the file's name only, never its
  folder (in the remote app it would be the uploaded name).
- The leave dialog's Save opens the same overwrite dialog, so every overwrite is confirmed in the same
  place.
- Every other save error (400, 404, 422, 500, and 409 for a target that is open in the app) turns
  the "Saving…" dialog into an error dialog with the message and OK. All save errors are shown in
  this one place, and the page behind it stays unchanged.
- 409 on Save opens the conflict dialog: Cancel, Discard and reload, Save as.
- 409 on an initial Save as opens its variant, the explanation dialog: Cancel, Discard and reload,
  Continue.
- All dialogs use the existing MUI `Dialog` pattern of the local app.
- Test check (task 4.1): no unit or e2e test asserts the look of a metadata field (background,
  border), so the read-only fields' move to `#f5f7fa` changes no existing test.

### D11 The draft keeps its archive registered

- While the draft has changes, the views re-request the archive metadata every 10 minutes, so the
  idle eviction (30 minutes by default) does not close an archive with unsaved edits.
- The registry's timeout and behaviour stay unchanged.

### D12 No tab warning after a lost session

- After a 401 no save is possible anymore, so the `beforeunload` warning is no longer registered.
- Otherwise the user could not leave the dead tab without a warning that offers nothing.

### D13 Placement of the actions and the saving dialog

- The changed-fields count, Discard, Save as and Save sit in the inspect page's bottom button row:
  Close stays on the left, the draft actions are right-aligned, with Save last as the filled main
  button. This keeps Discard away from Close; on narrow screens the group wraps below Close. That is where the desktop app has its file-level button, and the sibling pages use the
  same row.
- The shared views provide these actions to the host page; the local page renders them in its row.
  The desktop's page-level Apply/Discard in the pane header have no equivalent, since there is no
  page-level apply (D2).
- While a Save or Save as request runs, a "Saving…" dialog with an indeterminate progress indicator
  blocks the page. It cannot be closed and has no cancel, because Save as of a large archive copies the
  whole file and can take minutes. Cancelling a half-written copy is left out of this change.
- For Save as the dialog also says that the whole archive is copied, that this can take several
  minutes and that the window should stay open. A user who takes the page for frozen and reloads it
  gets a misleading load error after up to 30 seconds, since the save holds the archive's lock, and
  later "no longer open" without being told where the copy went (follow-ups 7 and 8).

### D14 The agent finishes running saves before exiting

- The registry counts running saves (Save and Save as).
- The agent's idle exit (`idle-exit-grace`) and the shutdown's `closeAll` wait until that count is 0,
  instead of closing a locked archive after `lock-timeout` (30 s). Closing the window during a long
  save therefore does not cut the save off.
- Alternative: keep the 30 s limit. Rejected, because a Save as of a large archive takes longer and
  would be cut off.

### D15 Save errors name their cause

- The problem details of a failed save get an optional `cause` field (OpenAPI updated). The problem
  type still names the outcome (`archive-not-reopened` keeps its type and adds the cause).
- The backend classifies the error by checking the file's state after the exception, not by parsing
  error messages, which depend on the OS language:
  - `missing`: `NoSuchFileException`, or the file no longer exists;
  - `read-only`: `AccessDeniedException`, or `Files.isWritable` is false;
  - `disk-full`: the file store's usable space is below the archive file's size. That size is the
    upper bound of what a save writes: siard-api may move every entry after the metadata;
  - `in-use`: any other `FileSystemException` while opening the file for writing (the check before
    writing, D5), which on Windows means another program holds it;
  - `other`: everything else, with the exception's message in `detail`.
- Customer wish behind it: "If saving fails, the archive is unchanged and I am told why." This change
  covers "told why". "Unchanged" holds for Save as and for every error caught before writing; for an
  in-place Save it needs idea 2.

### D16 Lost-archive view

- When a Save ends with `archive-not-reopened`, or a Save or Save as with 404, the archive is gone
  from the registry. Every further request would answer 404, so the views cannot keep showing pages.
- After the error dialog, the views show instead of the archive a message for the case and the list of
  all unsaved changes from the draft: location (the tree's names, e.g. `SampleSchema > TSIMPLE >
  Description`), field and text, selectable for copying. It is built from the draft alone, with no
  request, and covers edits on every page, not only the current one.
- Messages:

  | Case | Message |
  |---|---|
  | Save, could not be reopened | Saving failed and the file may be damaged; open a backup or copy of the archive and enter the changes again |
  | 404, Save or Save as, or any archive request while the draft has changes | The archive is no longer open; open it again and enter the changes |

- The same view follows when any other request of the archive answers 404 while the draft has changes,
  for example when the window gets the focus again after another tab closed the archive. Without it,
  the "no longer open" message replaced the page and the unsaved texts were gone without notice. There
  is no error dialog in this case, since the user did not start anything. Without changes, the plain
  message stays.
- The local app's archive page shows its own "no longer open" message (with the link back to the start
  page) only for an archive it could never load; once loaded, a 404 is left to the views.
- A Save as that fails otherwise keeps the source archive open (D6 closes the source only after the
  target is registered), so it ends in the normal error dialog with the draft intact.
- The bottom row shows only Close, without the leave dialog, since nothing can be saved anymore. The
  keep-alive (D11) stops.
- Why a list rather than the last page's fields: the edits may be on several pages, and showing pages
  would need requests to an archive that no longer exists.

### D17 Backend tests on Windows and macOS

- CI runs the core and local backend tests on Windows and macOS too (task 7.3). This change adds Windows-only cases (a
  file in use) and file handling that differs between the systems.
- Windows refuses to delete a file that is open. The first run showed two kinds of test failures
  that Linux never shows:
  - Two tests of this change deleted an archive file the registry held open. `errorsNeedSession` now
    uses a read-only file instead, and `missingFile` does not run on Windows, where an open archive
    cannot go missing this way.
  - Side fix in tests of earlier changes (saved connections, recent files): they never closed their
    SQLite database, so JUnit could not delete the temporary folder. They now close every database
    after each test; `AppDatabase.close()` became public for that. The app itself was not affected,
    since it opens the database once and closes it on exit.

### Deviations from the desktop app (for `docs/sad/web-app-differences-from-desktop.md`)

| Topic | Desktop | Web app | Reason |
|---|---|---|---|
| Unsaved changes | Apply/Discard per page; dialog on every page change; Home drops unapplied changes and writes applied ones into the file in place, both without asking | One draft per archive; dialog only when leaving; Save asks before overwriting | Fewer dialogs; no unasked overwrite |
| Save as | Not offered in the archive browser | Save as to a new file | The original file stays untouched |
| SIARD 1.0 | Editable; saving produces a file with 2.2 metadata and 1.0 tables | Read-only | Avoid invalid files until follow-up 1 |
| SIARD 2.1 | Upgraded to 2.2 on save without asking | Upgrade named in the overwrite dialog | The user decides |
| Changed fields | Not marked, not counted | Accent border and dot, also in the tree; number of changed fields in the button row | Changes are visible across pages |
| Concurrent saves | Last save wins | 409 with Cancel / Discard and reload / Save as | No silently lost edits |
| Disabled Save | No disabled save; an empty mandatory field shows its error only after Apply | Save and Save as disabled with the reason as a tooltip on hover and keyboard focus | The user sees why before trying |
| Saving indicator | No Save as; saving with Home shows no indicator | "Saving…" dialog until Save or Save as ends; Save as copies the whole file | The app is visibly still working |
| Save errors | General "Unexpected error" dialog | Error dialog naming the cause; damage warning and list of unsaved changes | The user can fix the cause and keeps the texts |
| View's original query, routine's source | Offered as editable, but saving fails with the generic field error, because siard-api refuses them in an existing archive | Read-only | Bug fix: the desktop offers an edit it cannot save |

## Risks / Trade-offs

- **Saving in place can damage the file.** A crash or full disk during an in-place save can leave the
  file damaged, as in the desktop app today. Mitigation: the overwrite confirmation suggests Save as;
  idea 2 addresses it properly.
- **The revision can miss a change.** It misses a change that keeps the size and lands within the
  file system's timestamp precision (e.g. 2 s on FAT). That is acceptable for the rare case of two
  editors; a hash would be too slow.
- **The 2.1 upgrade could also produce invalid files.** Mitigation: the spike (tasks 1.x) checks it
  first. If it fails, 2.1 becomes read-only like 1.0 and the specs are updated before implementation.
- **A hard stop can still damage a file:** killing the process or a power loss during an in-place
  Save can damage the archive file. D14 only covers the normal exit. Mitigation: idea 2.
- **A hanging save keeps the agent running** (D14), for example on a network drive that stops
  answering: after the last window is closed, the agent stays in the background invisibly. Mitigation:
  the user can end the process, and it is logged; idea 6 bounds the wait.
- **Long Save as blocks other tabs:** the source archive stays locked during a Save as, so another
  tab on the same archive waits, and its requests fail after `lock-timeout` (30 s). The saving tab is
  blocked by its own dialog anyway.
- **Back drops the draft:** the back button (visible in the default-browser fallback), a mouse's
  back button, Alt+Left or Cmd+[ and touchpad swipes leave the archive without asking, also in the
  app-window mode. Mitigation: follow-up 5; until then a known limitation.
- **Cause classification can be wrong:** `in-use` is inferred from a `FileSystemException` while
  opening for writing, and `disk-full` from the free space after the error. Mitigation: anything
  unclear falls back to `other` with the system's error text, so the user still learns the cause.
- **Concurrent writes by another program on Linux and macOS:** the OS does not stop another program
  from writing the archive file while a save runs, and the revision check only catches changes made
  before the save starts. Two programs saving the same archive at the same moment can damage it.
  Rare; idea 2 (temporary copy and atomic rename) would reduce it to "last save wins".
- **No manual check on Windows and macOS:** CI checks the behaviour there, not the look (fonts,
  layout, the browser's own leave warning, the packaged app window). Mitigation: a short check by
  someone on the team with Windows or macOS before a release.
- **Draft lost when the tab ends:** closing or reloading the tab, or a crash of the tab or browser,
  loses the draft, since it lives only in the browser (D2). The browser warning asks before a close or
  reload by the user; a crash gives no warning. This is an accepted consequence of D2.

## Follow-up changes and ideas

1. **Required follow-up:** convert SIARD 1.0 archives on Save as. siard-api would read every record
   from the 1.0 file and write a new 2.2 archive (metadata and all table data), instead of patching
   the old file. 1.0 archives then become editable through Save as.
2. **Idea:** safer Save through a temporary copy next to the file, replacing the original in one rename
   step.
   - Issue: each Save copies the whole file, which can take minutes for archives of many GB, so it
     needs a progress indicator.
   - Issue: it needs as much free disk space again as the archive's size, so Save can fail where it
     works today.
   - Measure with a large archive before deciding.
   - Customer wish: "If saving fails, the archive is unchanged." Only this idea guarantees that for
     Save; this change guarantees it only for Save as and for errors caught before writing (D15).
3. **Idea:** list the changes in the overwrite dialog, and in a conflict, name the fields that were
   changed in the file meanwhile. This uses the loaded values the draft already keeps (D2).
4. **Idea:** tabs warn each other through BroadcastChannel ("being edited in another tab", "saved in
   another tab"). The "being edited" state needs a heartbeat and an expiry time, otherwise the banner
   stays wrong after a tab crashes.
5. **Follow-up:** intercept the browser's back and forward navigation with the leave dialog. Move
   the local frontend to a data router (`createBrowserRouter` and `RouterProvider`, same routes) and use
   `useBlocker` on the archive route; this also replaces the `onClick` checks of D8.
6. **Idea:** bound how long the agent waits for a running save before exiting (D14), with a
   configurable limit such as `siard.agent.save-exit-timeout`, default 1 hour.
   - Why: otherwise a hanging save keeps an invisible agent process running forever, noticed only
     in the Task Manager or when the next start fails.
   - After the limit, the agent logs that the save was cut off and exits.
   - Issue: an in-place Save cut off this way can damage the file, as a hard stop does; a Save as only
     leaves its `.part` file.
7. **Idea:** answer an archive request during a running save at once with 503 and its own problem type
   (e.g. `urn:siard-suite:archive-saving`) instead of waiting up to the lock timeout, and show "This
   archive is being saved. Reload the page when saving has ended." Changes the registry, the API
   description and the browse views' messages.
8. **Idea:** after a Save as, the agent remembers that the source's archive id was replaced by the copy;
   a later request for the old id says "saved as `b.siard`" with a way to open it, instead of "no
   longer open".
