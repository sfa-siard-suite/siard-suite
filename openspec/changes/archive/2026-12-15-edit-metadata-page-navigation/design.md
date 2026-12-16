# Design

## Context

- **Leave dialog today:** the local frontend uses `BrowserRouter` with `<Routes>` (`main.tsx`, `App.tsx`).
  - Close and the app bar's links check the draft in their `onClick`: `leave/LeaveGuard.tsx` and
    `useGuardedClick` (edit-archive-metadata D8).
  - The browser's back and forward are not caught. React Router 8.5.1, already a dependency of both
    frontends, stops them only with `useBlocker`, which throws outside a data router.
- **Close** (`ArchiveInspectView.tsx`) sends `DELETE /api/archives/{id}` first and then navigates to `/`.
  The app's links leave without closing: the archive stays open until the agent evicts it (30 min idle)
  or exits (20 s after its last window).
- **Save as** ends in `ArchiveEditor` with `discard(); end(true); onSaved(newId)`. `onSaved` sets the
  page's `current` ref to the new id and navigates to `/archives/{newId}`, in the same tick as the
  state update of `discard()`, before React renders it.
- **The leave dialog** (`InspectActions.tsx`) calls `controls.save` and `controls.saveAs` directly.
  Only `DraftActions` knows the reasons that disable them (empty mandatory field, `fileWritable` false).
- **The tree pane** is a `nav` (`ArchiveBrowser.styles.ts`) without an accessible name. The archive
  response already carries `fileName`.

## Goals / Non-Goals

**Goals:**

- One path through which every navigation inside the app that leaves the archive passes, for asking
  and for closing.
- Save and Save as checks in one place, so no button can skip them.

**Non-Goals:**

- No dialog of the app's own when the tab is closed or reloaded, or another address is typed: browsers
  allow only their own `beforeunload` prompt, which stays as it is (requirement "The browser warns
  before a tab with unsaved changes is closed").
- No closing on page unload: a `fetch` with `keepalive` on `pagehide` cannot tell a reload from a
  departure, and closing on a reload would lose the archive (decided in the exploration: option 1).
- The remote web app's own router is not touched. It gets the tree title through the shared views.

## Decisions

### D1 Data router

- `main.tsx` creates the router with `createBrowserRouter` and renders `RouterProvider`. `App.tsx`
  exports its existing `<Route>` tree as route objects through `createRoutesFromElements`, so routes,
  layouts and paths stay the same.
- `test/render.tsx` (`renderAt`) uses `createMemoryRouter` with the same routes. The other tests that
  build their own `MemoryRouter` without the inspect page (`ArchiveView.test.tsx`,
  `ArchiveWizardLayout.test.tsx`) stay as they are.
- **Alternative:** catch `popstate` by hand, or use `unstable_HistoryRouter` with an own history.
  Rejected: the first fights the router over the URL, and the second is unstable API. The data router
  is the documented way, needs no new dependency, and its licence is unchanged (MIT).

### D2 One blocker on the inspect page

- `InspectActions` calls `useBlocker` with a function. It blocks when the draft is dirty
  (`changedCount > 0` and `lost === null`, as for `beforeunload` today) and the next location leaves
  the archive (D3).
- The leave dialog is open while `blocker.state === "blocked"`:
  - Stay → `reset()`;
  - Discard → `discard()`, then `proceed()`;
  - Save and Save as → `proceed()` once the save succeeded, `reset()` otherwise.
- Close only navigates to `/`; the app bar's links become plain links. `LeaveGuard.tsx`,
  `useGuardedClick` and `LeaveGuardProvider` are removed. This replaces edit-archive-metadata D8.
- After a lost session or archive, `dirty` is false, so nothing asks.
- While a Save or Save as started from the leave dialog runs, the blocker stays "blocked". A local
  `saving` flag hides the leave dialog meanwhile, so only the save's own dialogs show.
- **Alternative:** keep the onClick checks for Close and the links, and use the blocker only for back
  and forward. Rejected: two paths for the same dialog, and Close would still close before asking (D4).

### D3 "Leaving" is decided by the `current` ref

- A location leaves the archive when its path is neither `/archives/{current}` nor below
  `/archives/{current}/`, where `current` is the page's ref of the shown archive id (URL-encoded, as
  in the route).
- `onSaved` sets the ref synchronously before navigating. So the navigation of a Save as to
  `/archives/{newId}` does not count as leaving, although the blocker still decides with the dirty
  state of the last render (see Context).
- **Alternative:** compare with the route's `archiveId` and wait for the cleared draft to render before
  navigating. Rejected: it depends on render timing, which is what made the trap in the first place.

### D4 Closing when the inspect page unmounts

- `ArchiveInspectView` closes `current` (`DELETE`, errors ignored) when it unmounts, so when a
  navigation leaving the archive went ahead, with or without the dialog.
  - Moving in the tree and Save as keep the same route element, so they don't unmount and don't close
    (Save as replaces the archive on the server, which closes the old one).
  - A reload or a closed tab unloads the page without running cleanups, so it doesn't close either.
- `StrictMode` mounts, unmounts and mounts once more in development. The cleanup therefore schedules
  the `DELETE` with `setTimeout(0)`, and a new mount of the same page cancels it.
- **Moving to another archive's address** without unmounting, e.g. back from `/archives/{newId}` to
  the old archive's address after a Save as, keeps the route element. When the route's `archiveId`
  differs from `current`, the page closes `current` and takes the new id as `current`. After a Save as
  both are equal already, so nothing is closed.
- Closing also removes the archive's cached answers from the query cache. Otherwise, going forward
  to its address again finds the old data, and the page shows the views' message instead of its own
  "no longer open" with the link to the start page (spec "Back without changes closes the archive").
- Close no longer sends the `DELETE` itself; it only navigates (D2).
- **Alternative:** close from a location watcher in the layout. Rejected: the watcher only sees paths,
  not the `current` ref. After Save as in the leave dialog the path never shows the new id, so it would
  close the old archive and leave the copy open.

### D5 Save as in the leave dialog ends at the target

- `controls.save` and `controls.saveAs` take `{ openNewArchive: false }` (`SaveOptions`). Save needs
  it too: after a Save from the leave dialog, the conflict dialog can still offer Save as. `ArchiveEditor`
  keeps the flag in state for the dialogs of the flow and passes it on directly where the flow continues
  before React renders (a ref would be read during render, which the React Compiler lint forbids).
  `onSaved(newId, { open })` gets it. The host sets `current` either way and navigates to
  `/archives/{newId}` only when `open` is true.
- From the leave dialog the option is false. The dialog then calls `proceed()`, the page unmounts and
  D4 closes the copy. Save from the leave dialog continues the same way and closes the original.

### D6 Save checks in `ArchiveEditor`

- `DraftControls` gets `saveDisabledReason` and `saveAsDisabledReason`: the tooltip text, or `null`. They are the same
  texts `DraftActions` shows today ("Fill in all mandatory fields.", "The file cannot be written. Use
  Save as.").
- `start` (behind `controls.save` and `controls.saveAs`) and `chooseAndSaveAs` (called by the Save as
  buttons inside the save dialogs) return `false` without a request while their reason applies.
- `ReasonedButton` is exported from the shared package. The leave dialog uses it, so its disabled
  buttons look, stay focusable and explain themselves like the action bar's.
- `DraftActions` takes its reasons from the same values instead of computing them itself.

### D7 File name as the tree's title

- `ArchiveBrowser` renders the file name at the top of `TreePane` as a small, muted label: theme
  `text.secondary`, the body text size and `overflowWrap: "anywhere"`, so long names wrap. The `nav`
  gets the same name as `aria-label`.
- It is shown only once the archive response has data. With a 404 or 401 there's no title.
- It must not look like `PaneTitle`, the content pane's heading, so it is not a heading element.
- **Deviation from the desktop:** the desktop shows the file name in one line as the tree's top node.
  A long name makes the tree scroll sideways and is cut with "…", and hovering doesn't show the whole
  name (checked by running the desktop app). The web app wraps the title like its other tree entries
  (`ListItemText`), so the whole name stays visible without scrolling, even at 360 px.
- **Later, not in this change:** a better layout of the tree pane, for example letting the user change
  the width of the tree against the content pane.
- **Alternative:** the page title ("Data of sample.siard"), or the browser tab's title. Rejected in the
  exploration: the tree is where the desktop showed the file name, and the tab title was not wanted.

### D8 Tests

- **No test is removed.** The tests of the leave dialog in `ArchiveEditing.test.tsx` and
  `e2e/edit-metadata.spec.ts` stay and are adapted. "The app bar's link leaves after Discard" now also
  expects the `DELETE`. No coverage-equivalence matrix is needed.
- **Unit tests** use `createMemoryRouter`, and `router.navigate(-1)` stands for back. `renderAt` takes
  history entries before the path and an optional `StrictMode`. Because the close is deferred (D4),
  the test setup unmounts after each test and waits one timer tick, so the `DELETE` does not reach the
  next test's fetch stub.
- **e2e, other tab:** headless Chromium sends no focus or visibility event on `bringToFront`, so the
  test dispatches the `visibilitychange` that TanStack Query listens to on `window`.
- **e2e:** `page.goBack()` covers the real `popstate` path, `page.reload()` the reload, and two pages
  of one context the other tab. The long file name is tested at 360 px.

### D9 Docs

- `docs/sad/web-app-differences-from-desktop.md`:
  - the entry "The tree's top node shows the database name" says the file name is now the tree's
    title;
  - the unsaved-changes entry adds that back and forward ask too, and that leaving the archive page
    closes the archive. The desktop's Home also closed it.

### D10 A new archive id starts clean in the browse views

- `ArchiveBrowser` keeps the failure of its requests (no longer open, no session, load error) in its own
  state, and nothing clears it. Only its `ArchiveEditor` was keyed by the archive id. After Save as from
  the action bar, the inspect page moves to the copy without unmounting the browser, so a load error of
  the source, for example from a refetch that waited for the save's lock, stayed on the copy (review
  feedback).
- `ArchiveBrowser` now renders its content keyed by `archiveId`, so failure, draft and all state start
  fresh for each archive. The fix is in the shared component, so the remote app gets it without each
  host having to remember a `key`.
- **Alternative:** `key={archiveId}` on `<ArchiveBrowser>` in `ArchiveInspectView`. Rejected: it fixes
  only the local app.

## Risks / Trade-offs

- **[Risk] Back flickers the address:** on back, the browser changes the address first, and React
  Router puts it back while blocked. → Accepted, it's the router's documented behaviour. The e2e test
  checks the final route after Stay.
- **[Risk] Back past the app's first page** leaves the app; the router never sees it. → The browser's
  `beforeunload` prompt covers it, as for closing the tab. The launch URL itself is not in the history,
  because the server redirects it to `/`.
- **[Risk] The `setTimeout` guard of D4** could close too late if the page unmounts while the tab is
  being closed. → A closed tab leaves the archive to the agent's exit, as today.
- **[Trade-off] Leaving closes the archive in every tab:** another tab showing the same archive loses
  it. Without changes it shows "no longer open", with changes the list for copying (already specified
  in edit-archive-metadata).
- **[Risk] Only one `useBlocker` per router:** React Router warns at a second one. → The inspect page
  is the only user. A later page that holds a draft must share it or replace it.

## Follow-ups

1. **Idea:** a load error should not hide a draft for good (review feedback). Today every failure other than
   404 and 401 becomes "load": it replaces the whole content, switches editing off and is never cleared,
   so a 5xx on any page, for example a refetch on focus that waits for a running save's lock (up to
   `siard.archives.lock-timeout`, 30 s), hides unsaved changes without the list for copying that "no
   longer open" shows. Proposal: clear "load" once a request of the archive succeeds again and keep the
   draft visible meanwhile, rather than showing `LostArchive`, whose text says the archive is gone. Fits
   with idea 7 of edit-archive-metadata (an immediate 503 "being saved"), which without this would make
   the error more frequent, not less.
