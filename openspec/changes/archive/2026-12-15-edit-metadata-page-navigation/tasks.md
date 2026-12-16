# Tasks

## 1. Data router (design D1)

- [x] 1.1 Switch `local/frontend/src/main.tsx` to `createBrowserRouter` and `RouterProvider`, with `App.tsx` exporting its existing route tree through `createRoutesFromElements` (paths and layouts unchanged); switch `src/test/render.tsx` (`renderAt`) to `createMemoryRouter` with the same routes. Verify: all local frontend unit tests pass unchanged (`./gradlew :siard-web:check`) and `./gradlew :siard-web:local:e2eTest` passes.

## 2. Save checks in one place (design D6)

- [x] 2.1 In `frontend-shared` `ArchiveEditor`, add `saveDisabledReason` and `saveAsDisabledReason` to `DraftControls`, make `start` and `chooseAndSaveAs` return `false` without a request while their reason applies, take `DraftActions`' reasons from the same values, and export `ReasonedButton`. Verify: new tests in `editing.test.tsx` show that `controls.save()` and `controls.saveAs()` with an empty mandatory field, and `controls.save()` with `fileWritable` false, resolve `false` and send no request; the existing action-bar tooltip tests still pass.

## 3. Blocker, leave dialog and closing (design D2-D5)

- [x] 3.1 In `InspectActions.tsx`, replace the guard with `useBlocker` (dirty and leaving by the `current` ref, D3), open the leave dialog on `blocker.state === "blocked"` with Stay → `reset`, Discard → `proceed`, Save/Save as → `proceed` on success and `reset` otherwise, and use `ReasonedButton` with the reasons of 2.1 for its Save and Save as. Verify: unit tests in `ArchiveEditing.test.tsx` for the scenarios "Back asks", "Moving within the archive does not ask", "Stay, and a failed save", "Still asking after a reload on focus", "Mandatory field empty", "File the agent may not write" and "No dialog without a session", with `router.navigate(-1)` for back.
- [x] 3.2 In `ArchiveInspectView.tsx`, make Close only navigate to `/`, close `current` on unmount through a `setTimeout(0)` that a remount cancels (StrictMode), close `current` when the route's `archiveId` changes to another id (D4), and pass the open option of D5 to `onSaved`. Verify: unit tests for "Back without changes closes the archive" (exactly one `DELETE`), "Staying in the archive keeps it open" (tree moves and action-bar Save as send no `DELETE`), "Closing fails" (404) and "Leaving without a session" (401), "Save as from the leave dialog" (the new archive's `DELETE`, route `/`), and that rendering in `StrictMode` sends no `DELETE`.
- [x] 3.3 Remove `src/leave/LeaveGuard.tsx`, `useGuardedClick` and `LeaveGuardProvider`; the app bar's home and About links become plain router links. Adapt "the app bar's link leaves after Discard" to expect the `DELETE`. Verify: `grep -rn "LeaveGuard\|useGuardedClick" siard-web/local/frontend/src` finds nothing and `./gradlew :siard-web:check` passes.
- [x] 3.4 Add e2e tests to `e2e/edit-metadata.spec.ts`: `page.goBack()` with a changed field shows the leave dialog, Stay keeps the route and text, Discard reaches `/open` with the file's bytes unchanged; `page.reload()` without changes shows the archive again; two pages of one context show "Archive closed in another tab" (back in A, B lists its change and going back in B shows no dialog). Verify: `./gradlew :siard-web:local:e2eTest` passes.
- [x] 3.5 Update `docs/sad/web-app-differences-from-desktop.md`, unsaved-changes entry: back and forward ask too, and every way of leaving the archive page inside the app closes the archive. Update edit-archive-metadata's references in comments that name D8 (`InspectActions.tsx` header). Verify: the entry names the change and `grep -rn "D8" siard-web/local/frontend/src` only finds references to this change's design.

## 4. File name above the tree (design D7)

- [x] 4.1 In `frontend-shared` `ArchiveBrowser.tsx`, render `fileName` as a muted, wrapping label at the top of `TreePane` once the archive data is there, and name the `nav` with `aria-label`. Verify: tests in `ArchiveBrowser.test.tsx` for "Title above the tree" (text `sample.siard`, navigation region named `sample.siard`, top node `Sample Database`), "Archive not open" (404: no title) and "Title without a session" (401: no title, callback called).
- [x] 4.2 Add an e2e test for "Long file name at 360 px" (a copy of `sample.siard` with an 80-character name; the whole name visible and `document.documentElement.scrollWidth <= 360`), and check that after Save as from the action bar the title shows the new name. Verify: `./gradlew :siard-web:local:e2eTest` passes.
- [x] 4.3 Update the entry "The tree's top node shows the database name" in `docs/sad/web-app-differences-from-desktop.md`: the file name is now the tree's title, and a long name wraps, while the desktop shows it in one line, scrolls the tree sideways and cuts it with "…" without showing it on hover. Verify: the entry names this change and the desktop behaviour.

## 4b. A new archive id starts clean (design D10, review feedback)

- [x] 4b.1 In `frontend-shared` `ArchiveBrowser.tsx`, render the browser's content keyed by `archiveId`, so a failure of the previous archive does not stay. Verify: a test in `ArchiveEditing.test.tsx` for "Save as after a load error": a page of `a1` answered 500 shows the load error; moving to `/archives/a2` shows `a2`'s description; the test fails without the key.

## 5. Verification

- [x] 5.1 Run `./gradlew :siard-web:check`, then `./gradlew :siard-web:local:e2eTest` as its own command, and `openspec validate edit-metadata-page-navigation --strict`. Verify: all three pass.
- [x] 5.2 User step, manual test in the running local app (`./gradlew :siard-web:local:backend:quarkusDev` or the packaged app), each with a copy of `sample.siard`:
  1. Change the database description, press the browser's back button → the leave dialog appears; Stay → the page and the text stay.
  2. Back again → Discard → the previous page; forward → "This archive is not or no longer open" with the link to the start page.
  3. Open the copy again, change a field, click a table in the tree and press back → no dialog, the change is kept.
  4. Clear the database name, press Close → Save and Save as in the dialog look disabled and their tooltip says "Fill in all mandatory fields."; Discard leaves.
  5. Make the copy read-only, open it, change a field, press back → Save is disabled with "The file cannot be written. Use Save as."; Save as with a new name → the start or open page; the new file holds the change.
  6. Open an archive with a long file name → the name is above the tree, wrapped, and the tree's top node is still the database name; same check at 360 px window width.
  7. Reload the archive page without changes → the archive is still shown.
  Report each step's result; the agent marks this task done only after the report.
- [x] 5.3 User step: push the branch and check that the CI jobs "Local web app (ubuntu-22.04)", "(windows-latest)" and "(macos-latest)" pass. Report the result; the agent marks this task done only after the report.

## Workflow follow-up

- Archive this change after review.
