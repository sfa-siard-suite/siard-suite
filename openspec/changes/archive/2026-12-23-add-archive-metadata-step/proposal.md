# Proposal

## Why

The local web app's archive wizard ends at the preview: the user can look at the database's structure but cannot go on to archive it. The desktop app's next step is the metadata page, where the user describes the database, sets the archiving options and chooses the target file. This change adds that step; the archiving run follows in the next change.

## What Changes

- The preview step gets a **Next** button once the structure is shown.
- New wizard step "Metadata" with every field of the desktop page, in three groups:
  - **About the database**: database name (read-only), description, data owner (mandatory), time of origin (mandatory)
  - **Contact for questions**: name, contact details
  - **Archiving options**: folder for large objects, "Archive views as tables"
- Large objects can go into a separate folder. By default it is created next to the archive file; another one is chosen with the app's file chooser. In the desktop it is a text field under "Who has archived?".
- The step has two actions, as in the desktop: **Archive database** (primary; desktop: "Next") and **Save metadata only** (outlined). While a mandatory field is empty both are disabled with the tooltip "Fill in all mandatory fields.", as in metadata editing.
- A line under "Archiving options" says that they only apply to Archive database.
- Both actions ask for the target file, suggesting the database name. **For now the step ends there**: nothing is written, nothing is started and no message is shown.
- The wizard's buttons get the archive page's look on every step. On the preview, the structure and the buttons are one card that fits the window, so Next is always in view.
- Going on to the metadata page keeps the preview and its database connection open for the archiving run. The preview page's idle timeout applies there too: 30 minutes without a request close both. Entered values survive going back to the preview and forward again.
- If the preview was closed (idle timeout, or a second window started a new one), the page lists the entered values for copying, as metadata editing does for a closed archive.

Out of scope, for the follow-up change:

- The archiving run with its progress, using the chosen target file and options.
- Writing the file for "Save metadata only".
- The result page for both actions: what was written, its path, show in folder, open the archive, back to the metadata.

No release is planned between this change and the follow-up.

## Capabilities

### New Capabilities
- `local-web-archive-metadata-step`: the archive wizard's metadata page — its fields and prefilled values, mandatory fields, archiving options, choice of the target file, and how long the preview and the entered values are kept.

### Modified Capabilities
- `local-web-archive-wizard`: a fourth step "Metadata" in the frame, the step indicator and the action bar; the preview step gets the primary action Next.
- `local-web-database-preview`: the preview page has Next, which opens the metadata step without closing the preview.

## Impact

- `siard-web/local/frontend`: new route and page, step definition, Next on the preview, a secondary action and a disabled reason in the wizard's action bar, unit and e2e tests.
- `siard-web/frontend-shared`: texts in de, fr, it and en.
- `siard-web/local/backend`, `siard-web/backend-core`: none. The page uses the existing preview stream, archive and file endpoints.
- `docs/sad/web-app-differences-from-desktop.md`: entries for the deliberate deviations.
- No new dependencies. Runs on Windows, macOS and Linux; paths are kept as the agent returns them.
