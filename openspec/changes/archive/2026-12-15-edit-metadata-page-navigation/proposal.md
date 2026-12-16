# Proposal

## Why

Since the previous change, `edit-archive-metadata` (archived as
`2026-12-14-edit-archive-metadata`), Close and the app's own links ask before leaving an archive with
unsaved metadata changes. The browser's back and forward buttons do not: they leave the page and drop
the draft without a word, which is how a user most easily loses changes by accident. The previous
change deferred this on purpose (its design D8 and follow-up 5), because React Router can only stop
these navigations in its data-router mode. This change is that follow-up.

Two smaller gaps on the same page go with it:

- **The leave dialog skips the save checks:** its Save and Save as stay enabled with an empty
  mandatory field or a file the agent may not write. Save then sends a request the backend refuses
  with 422, and Save as asks for a target file first. The action bar disables both in these cases.
- **The file name is not shown:** the desktop app shows the archive's file name at the top of its
  tree. The web app shows the database name there (a recorded deviation), so the file name appears
  nowhere on the page.

## What Changes

- **Back and forward ask too:** with unsaved changes, every navigation inside the app that leaves
  `/archives/{archiveId}/…` asks in the leave dialog first: Close, the app's links, and the browser's
  back and forward buttons. Moving within the archive (tree, pages) never asks. Closing the tab,
  reloading it or typing another address keeps showing the browser's own warning, as today; a browser
  does not allow its own dialog there.
- **Leaving closes the archive:** every navigation inside the app that leaves the archive closes it on
  the server, not only Close. Before, the app's links kept it open until the agent evicted it. Closing
  the tab, reloading or typing another address do not close it, so a reload keeps working.
- **Save as in the leave dialog:** writes the copy, then continues to where the user was going and
  closes the copy, the same as Save does with the original.
- **The leave dialog checks like the action bar:** with an empty mandatory field, Save and Save as are
  disabled with the tooltip "Fill in all mandatory fields."; with a file the agent may not write, Save
  is disabled with "The file cannot be written. Use Save as.". No save request is sent in these cases,
  from any button.
- **The file name above the tree:** the shared browse views show the archive's file name (without its
  folder) as the title of the structure tree, in both web apps. The tree's top node stays the database
  name. The browser tab's title does not change.
- **Router:** the local frontend moves to React Router's data-router mode (same package and version,
  same routes); the onClick checks of the app's links (edit-archive-metadata D8) go away.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `local-web-archive-inspection`: "Leaving an archive with unsaved changes" covers the browser's back
  and forward; new requirements say that every way of leaving inside the app closes the archive, and
  that the leave dialog checks Save and Save as like the action bar.
- `archive-browsing`: a new requirement for the file name as the structure tree's title.

## Impact

- **Local frontend (`siard-web/local/frontend`):**
  - `main.tsx` and `App.tsx` (data router);
  - `views/InspectActions.tsx` (blocker and leave dialog);
  - `views/ArchiveInspectView.tsx` (closing on leaving, Save as);
  - `leave/LeaveGuard.tsx` (removed);
  - `test/render.tsx`, `views/ArchiveEditing.test.tsx`, `e2e/edit-metadata.spec.ts`.
- **Shared frontend (`siard-web/frontend-shared`):**
  - `archive/editing/ArchiveEditor.tsx` (`DraftControls` gets the reasons, and Save/Save as refuse
    while one applies);
  - `archive/ArchiveBrowser.tsx` (tree title);
  - i18n only if the tree title needs a label.
- **Backend:** no change. `fileName` is already in the archive response.
- **Dependencies:** none new. `react-router` 8.5.1 is already used; only its data-router API is added.
- **Docs:** `docs/sad/web-app-differences-from-desktop.md`: the tree's top node entry (the file name is
  the tree's title) and the unsaved-changes entry (back and forward ask too).
