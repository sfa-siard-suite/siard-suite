# Proposal

## Why

Issue #242: users of the local web app want to export selected tables of an open archive as HTML to a folder, to view the data outside SIARD Suite: SFA staff who work with SIARD Suite sometimes want a better view of the data in a browser, and the pages can also be given to people who do not have it. The desktop has this export, but its shared exporter in siard-api builds each table as one string and parses it again with Jsoup, so very large tables fail; it also writes archive values into the HTML unescaped, lets tables of the same name in different schemas overwrite each other and writes LOB files to paths taken from the archive without checking them. The web export needs those fixed first, and the desktop gets the fixes with it.

## What Changes

- **siard-api HTML export** (shared by desktop and web):
  - Writes each row straight to the output instead of building and re-parsing the whole page, so a table of any size is exported with constant memory, and reports progress per row.
  - Escapes every archive value, column name, table name and description; a `<script>` in the data is shown as text.
  - **BREAKING** (export layout): writes `<target>/<schema>/<table>.html` and the table's LOBs to `<target>/<schema>/<table>/`, instead of `<target>/<table>.html` and one shared `lobs/` folder. Schema and table names are made valid file names on Windows, macOS and Linux.
  - Checks every file it would write before writing anything and stops, naming the file, when one exists; nothing is overwritten.
  - Rejects a LOB path that would leave its table's folder.
  - Writes text LOBs as UTF-8 on every platform.
  - LOBs stored outside the archive are shown by their file name only, with no link and nothing read.
- **Desktop**: selects tables by schema and table instead of by name and uses the new layout; an export that stops (existing file, error) shows the desktop's error dialog instead of failing silently.
- **Local web app**:
  - Archive page: an outlined Export button opens a dialog with the archive's schema > table tree (tables only, as in the desktop) and the folder chooser.
  - The export runs as a job in the agent; the dialog shows its progress (rows and tables done) and has Cancel. Cancel, a failure or the last window closing stops the job and deletes the files it wrote.
  - When done, the dialog offers "Show in file browser".
  - Export is disabled while the archive has unsaved metadata changes.
  - Start page: the Export button (inert until now) opens a `.siard` file and shows its archive page with the export dialog open.
- Deviations from the desktop are recorded in design.md and `docs/sad/web-app-differences-from-desktop.md`.

## Non-goals

- Formats other than HTML (CSV and others). The API takes a `format` field that only accepts `html`, so later formats can be added without changing the request.
- Copying LOBs stored outside the archive into the export.
- Restructuring the `/api/events` stream for job events; the export has its own event stream, like the database preview.
- An export in the remote web app.

## Capabilities

### New Capabilities
- `archive-html-export`: exporting tables of a SIARD archive as HTML files with their LOBs to a folder, as siard-api does for the desktop and the web app: layout, file names, escaping, LOB handling, no overwriting, progress and cancelling.
- `local-web-table-export`: the local web app's export: the export dialog on the archive page, the export job API with progress, cancelling and clean-up, and showing the result in the file browser.

### Modified Capabilities
- `local-web-start-page`: the Export button is no longer inert; it opens a `.siard` file and shows the export dialog on its archive page. Upload stays inert.

## Impact

- `siard-api`: `ch.admin.bar.siard2.api.export` (HtmlExport, HtmlTemplate, LobFileHandler, renderers), a new table export entry point; `Table.exportAsHtml` keeps working for existing callers.
- `siard-suite-app`: `TableExporterService`, `ExportSelectTablesDialogPresenter`.
- `siard-web/local/backend`: new export job resource under `/api/archive-files/{archiveId}/exports`, committed `openapi.yaml`.
- `siard-web/local/frontend`: archive page Export button and dialog, start page Export entry, i18n keys (de, en, fr, it), Playwright e2e test.
- `docs/sad/web-app-differences-from-desktop.md`: new entries.
- No new dependencies; Jsoup is no longer needed by the export. Runs on Windows, macOS and Linux.
