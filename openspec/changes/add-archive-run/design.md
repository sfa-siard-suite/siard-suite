# Design

## Context

See proposal.md for the motivation. What shapes the approach:

- A ready preview is an archive in the registry with a temporary structure-only file. Its release closes the JDBC connection and deletes the file. The password is not kept, so this connection is the only way to archive without asking again.
- The registry gives an archive to one request at a time (a lease) and closes it after 30 minutes without use.
- `PrimaryDataFromDb` checks for a cancel after each row and each table, but reports only a percentage. When a table fails, it leaves its result set, its ZIP entry and its temporary large-object folder open.
- `siard-cmd` limits each query to 30 seconds by default. The desktop sets no limit (its option defaults to 0).
- Every window keeps one event stream open, `/api/events`. Browsers allow 6 connections per host over HTTP/1.1, shared by all windows.

Desktop reference: `ArchiveDownloadPresenter`, `archive-download.fxml`, `DatabaseLoadService`, `ArchiveHandler`, `AbortDialogPresenter`. It uses one page for progress and result, and its progress listener never reports a cancel: Cancel closes the connection, and no code deletes the half-written file.

## Goals / Non-Goals

**Goals:**
- A `.siard` file at the target path is always complete.
- The user is never bound to the page while a run goes on.

**Non-Goals:**
- A general job framework. The run follows the preview's and the export's pattern; the three stay separate.
- Changing what the desktop or the CLI writes.

## Decisions

### D1 API
All under `/api/archive-runs`, in the package `localwebapp.archiving`:

| Request | Answer |
|---|---|
| `POST` `{previewId, kind: "full" \| "metadata", path, metadata, lobFolder?, viewsAsTables}` | 202 `{runId}` |
| `GET /{runId}` | the run: `previewId`, `dbName`, `kind`, `path`, `metadata`, options, `seen`, state, and once done the records per table |
| `DELETE /{runId}` | 204; cancels a running run, changes nothing once it has ended |
| `PUT /{runId}/seen` | 204; the result was seen or dismissed |

How the entered values travel:

1. While the user fills in the form, the values are in the wizard's draft in the browser. The agent does not know them.
2. "Archive database" or "Save metadata only" sends the draft as `metadata`, with the options, in the `POST`.
3. The agent writes them into the archive and keeps them with the run.
4. After a cancel or a failure, "Back to metadata" reads them with `GET` and fills the draft again (D9).

The browser needs the agent's copy because leaving the wizard deletes the draft. The draft holds only values the user entered or changed; for the others the agent keeps what a new archive has, so nothing is missing in the file.

Refusals of `POST`: 400 malformed; 404 unknown preview or one that is not ready; 409 with type `archive-run-running`, `lob-folder-exists` (detail: the path) or `target-open`; 422 with type `target-not-writable` or `lob-folder-not-writable`. The metadata page shows them, and its form stays as it is.

One run exists at a time. An ended run stays readable until the next one starts or the agent exits. It is kept in memory only.

### D2 Run state on the window's event stream
`/api/events` gets a second event, `archiveRun`, with the current run or `null`. It is sent after `connected` on every new stream, and then on each change: whole percent, table, phase, state, seen. It carries neither the entered metadata nor the records per table; the page gets those with `GET`.

`useAgentEvents` is called once in `ConnectedLayout`, which gives the run to the header, the start page and the wizard through a context. This is the restructuring that `events.ts` announces for the first job event.

Alternative: an own stream per run, like the preview and the export. Rejected: every window needs the run's state all the time for the header, and a second permanent stream per window would use up the browser's 6 connections with three windows.

The run page also sends `GET /{runId}`, because an `EventSource` cannot tell a 401 from other errors. It requests again when the event says that the run ended.

### D3 States
```
            POST
             |
             v
  running (structure) --> running (records) --> done
       |                       |
       +-----------+-----------+
                   |
        failed <---+---> cancelled
```
- `running`: `phase` (`structure`, `records`; `saving` for metadata only), `percent`, `table`, `tablesDone`, `tablesTotal`, `cancelling`. The percentage starts at 0 again for the records, as in the desktop.

  | Action | `phase` | What happens | Shown on the page |
  |---|---|---|---|
  | Archive database | `structure` | the structure is read again (D6) | "Reading the database structure", bar |
  | | `records` | the data is read table by table | "Archiving public.orders", bar, "3 of 12 tables" |
  | Save metadata only | `saving` | the preview's structure is written with the metadata | "Saving metadata", bar without a percentage |
- `done`: `records` (total; absent for metadata only).
- `failed`: `problem` and, if a table was being read, `table`.
- The run frees or closes everything (D5) before it publishes a final state, so "Back to metadata" never waits for a lease.
- A cancel is checked for the last time before the rename (D4). After that, the run ends as `done`.

### D4 The target file
The archive is written to `<target>.part` next to the target. When it is closed, it is opened once read-only as a check and renamed to the target, atomically where the file system allows it. This is what "Save as" does. The file chooser has already asked whether to replace an existing file. After a cancel or a failure the part file is deleted and an existing target has not been touched.

A part file left by a crash is replaced by the next run with the same target, as in "Save as".

Alternative: write directly to the target and delete it on failure, like the export. Rejected: the export never replaces files, but here the user may have agreed to replace an older archive, which would be lost.

A target that is open in SIARD Suite is refused with 409, because Windows cannot replace an open file. The registry gets a method that answers this; its existing check for "Save as" uses the same code.

Closing in the right order matters on Windows, which cannot delete an open file. `PrimaryDataFromDb` closes the result set, the statement and the table's writer also when a table fails, and siard-api deletes the temporary large-object folder even if copying from it fails. If `Archive.close()` fails on a half-written archive, the run closes the archive's ZIP file directly.

### D5 Connection and lease
- **Claim:** `DatabasePreviews` hands out the ready preview's archive id and connection to at most one run. While claimed, starting or deleting a preview answers 409 `archive-run-running`. The claim is made under the lock of `DatabasePreviews`, so a new preview and a run cannot overtake each other.
- **Lease:** the run holds the lease of the preview's archive from start to end, as the export does. So the idle timeout cannot close the connection, and the end of the run counts as use.
- **What it holds:** a full run reads in one transaction on the preview's connection, which keeps the tables from being changed structurally. It ends with a rollback, also after a cancel or a failure.
- **Who else could use the archive meanwhile:** the wizard's pages of this preview. They are not shown during a run (D8), so their reload on window focus does not wait for the lease.
- **After success of a full run:** the preview is closed, and with it the connection and the temporary file.
- **After a cancel, a failure or "Save metadata only":** the preview is given back, and its 30 minutes start again. If the rollback fails or the connection is no longer valid, the preview is closed instead, and the metadata page lists the entered values as it does today.

### D6 Writing a full archive
As in the desktop, the run reads the structure again instead of reusing the preview's file: "Archive views as tables" changes it, and it then matches the data. Then it sets the metadata and the large-object folders, reads the records, and closes the archive.

- The query timeout is 0 (none), as in the desktop. The default of 30 seconds would stop the query of a large table.
- `PrimaryDataFromDb` gets an optional listener that is told each table it starts, with its position and the number of tables. `Progress` stays as it is, because the desktop and other modules use it. The run remembers the table that was started last, because a database error often does not say which table was being read, and names it if the run fails.
- The records per table are read from the archive's metadata after the download, as in the desktop. siard-api sets them to the number it has written.
- A `DATALINK` value is read through its URL by `siard-cmd`, as in the desktop and the CLI. This is content the user's own database refers to and part of what is archived. **Decision:** unchanged here; the rule not to open what an archive refers to concerns reading archives.

### D7 Large objects in a separate folder
- The agent turns the chosen path into a `file:` URI. The desktop's way lowercases it and fails for spaces (design D7 of `add-archive-metadata-step`).
- Each top-level large-object column (the desktop's types: BLOB, CLOB, NCLOB, BINARY, VARBINARY) gets the subfolder `<schema>/<table>/<column>/`. The names are made valid and unique with the export's `ExportNames`, which becomes public. They keep upper and lower case, unlike in the desktop.
- **No overwrite:** siard-api names the files `record0.bin`, `record1.bin` and so on for every archive, so existing files may belong to another archive. If any of these subfolders exists already, the run does not start. `POST` checks this with the preview's structure, so the user learns it at once. The run checks again after it has read the structure, because views as tables add columns, and then fails with `lob-folder-exists`. No record has been read at that point. The message names the first subfolder found and says that there may be more.
- **Clean-up:** the run creates the column folders itself, so everything in them is its own. After a cancel or a failure it deletes them, and the schema and table folders it created. After success it removes those that stayed empty.
- "Save metadata only" ignores the folder and the views option and writes no folder into the file, as the page says.

Alternatives: asking and then overwriting could damage another archive and cannot be undone by a cancel; adding "(1)" to a name mixes two archives in one folder and needs another naming scheme in siard-api.

### D8 One run at a time in the frontend
```
+--------------------------------------------------+
| (i) mydb is being archived (58 %).               |
|     You can archive another database when it     |
|     has finished.                                |
|                                [Show progress]   |
+--------------------------------------------------+
```
- **Start page:** Archive is a `ReasonedButton` with the tooltip "mydb is being archived. You can archive another database when it has finished."
- **Wizard:** the layout shows the message above instead of the step on `/archive`, the preview and the metadata page. It keeps the draft.
- **Connection details:** the form stays, so that a second window loses nothing typed; the message is shown above it and Connect is disabled with the same reason.
- **Agent:** refuses with 409 (D1, D5).

When the run ends, the pages return to normal by the event.

### D9 The run page
`/archive/run/:runId` is the fifth entry of `archiveSteps`, titled "Archiving". It uses the form width, the frame and the action bar of the other steps in all its states.

```
 running                                failed
 Archiving mydb                         (!) Archiving failed
 Archiving public.orders                The connection to the database was
 [########------]  58 %                 lost while archiving public.orders.
 3 of 12 tables                         No file was saved.

 [Cancel]                                     [Home]  [[Back to metadata]]

 done                                   metadata only
 (ok) Archive successful                (ok) Metadata saved
 12 345 records archived                Storage location
   public.customer    1 200 records     /data/mydb.siard
   public.orders     11 145 records     [Show in file browser]
 Storage location
 /data/mydb.siard
 [Show in file browser]

          [Open archive]  [[Home]]   [Back to metadata] [Open archive] [[Home]]

 [[ ]] = contained main action
```
- The actions of an ended run are grouped on the right, with the main action last, as in the other steps. So Home and "Back to metadata" change places after a failure.
- As in the desktop, Home is the main action of the result. After a failure it is "Back to metadata". The desktop offers only Home there.
- "Open archive" opens the written file like Open on the start page and goes to `/archives/{id}`. The desktop calls it "View archive"; the web app's word for this is "Open".
- The list of tables scrolls inside a limited height, so the path and the buttons stay in view.
- Cancel asks with the wizard's dialog and texts. Confirming sends `DELETE`; until the run has ended, the page says "Cancelling…" and Cancel is disabled. Then it goes to the metadata page. If the run ends while the dialog is open, the dialog closes and the result is shown.
- **Refilling the draft:** when the page returns to the metadata page, it sets the wizard's draft from the run's `metadata` and options. The draft in React does not survive leaving the wizard, so without this the form would be empty. After a successful full run the draft is cleared.
- The connection form's values travel in the router state as today. If the user left the wizard during the run, they are gone. If the preview was closed as well, Back on the metadata page then cannot open the filled-in connection form (`/archive/connection`) and opens the wizard's first page (`/archive`, saved connections) instead, as it already does without these values.
- A step can hide the frame's Back and Cancel, and give its own confirmed Cancel that stays on the page. The other steps behave as before.

### D10 Header indicator
A run is shown in the app bar in every window that is not on its page:
```
running:  [ o Archiving 58 % ]           --> run page
done:     [ (ok) Archiving done     x ]  --> run page (then it is seen)
failed:   [ (!) Archiving failed    x ]  --> run page (then it is seen)
```
- It is an outlined chip. The user chose it over plain text in the bar and a progress line below the bar.
- The database name is in the tooltip and in the accessible name, not in the chip: it can be long, and there is only one run. After "Save metadata only" the texts are "Saving metadata", "Metadata saved" and "Saving failed".
- Showing the run page in an ended state, or the x, sends `PUT /seen`. The event removes the indicator in all windows. A cancelled run is never shown.
- Below 600 px only the icon and the percentage are visible; the accessible name stays the full text with the database name.
- The end of a run is announced to screen readers once (`role="status"`); the percentages are not.

Alternative: no indicator, and leaving asks and cancels as in the desktop. Rejected with the user: a long run would bind them to the page.

### D11 Leaving and exiting
Inside the app nothing asks, because nothing is lost. While a run is running, every window asks through the browser before it is closed or reloaded; the page cannot tell which window is the last.

- **Reload:** the window connects again within the agent's grace period (20 seconds), so the run goes on.
- **Last window closed for longer than that:** the agent exits, as today, and the run is cancelled and its files deleted. The agent does not finish the run first.

On exit, `ArchiveRuns` observes the shutdown before the registry does, cancels the run, closes the connection so that a long query ends at once, and waits for the clean-up up to the lock timeout.

Alternative: let the agent finish the run without a window. Rejected: a process without a window that holds a database connection cannot be seen or stopped by the user.

### D12 Cancel during a long query
Cancel first asks the run to stop at the next point where it checks: after a record or a table. The connection then stays open, and the user can try again without the password.

If the run has not ended 10 seconds later, for example because the database is still preparing a result, the agent closes the connection. The run ends as cancelled, and the user has to connect again; the metadata page lists the entered values. The files are deleted in both cases, and the database is only read, so nothing in it can be left half-done.

### D13 Failure reasons
Driver messages can repeat connection properties, so neither the API nor the log contains them, as with the preview. The run classifies the failure:

| `problem` | When |
|---|---|
| `connection-lost` | SQLState class 08, or the connection is no longer valid |
| `access-denied` | SQLState 42501 or the vendors' codes for a missing permission |
| `disk-full` | an I/O error, and the target's or the temporary folder's disk is nearly full |
| `target-not-writable` | the part file cannot be created, written or renamed |
| `lob-folder-exists` | D7 |
| `other` | anything else |

The page names the reason and the table. For `other` it refers to the log file, which has the exception's class, SQLState and table.

### Changed test assertions

| Existing assertion | Replacement |
|---|---|
| `ArchiveMetadataView.test.tsx` "%s asks for the target file": after choosing, the form stays and only `GET` requests were sent | the same test up to the chooser's suggested name; then "Archive database starts a run" and "Save metadata only starts a run": one `POST` with the draft, and the route is the run page. That the form keeps its values is asserted in "The agent refuses the start" |
| `archiveSteps.test.ts` "declares implemented steps in workflow order": four steps | the same test with "Archiving" as the fifth step |
| `ArchiveWizardLayout.test.tsx` step titles in each language and without a session: four titles | the same tests with the fifth title |

`archiveSteps.test.ts` "resolves %s to step %i", `EventStreamTest` and the 360 px tests in `e2e/archive-wizard.spec.ts` are extended and keep their cases. "Entered values are not sent" stays valid: it does not activate an action.

### Deviations from the desktop
To be added to `docs/sad/web-app-differences-from-desktop.md`: progress names the table; cancel and failure leave no file; existing large-object folders are not overwritten, and folder names keep their case; leaving does not cancel, with the header indicator; "Save metadata only" shows a result; failure offers "Back to metadata"; "Open archive" instead of "View archive"; one run at a time; the connection is closed after success.

## Risks / Trade-offs

- [A long transaction on a busy database] → same as in the desktop; it ends with the run.
- [The connection breaks during a run of hours] → the run fails with a clear reason and starts from the beginning on the next try. Continuing is out of scope.
- [The disk needs room for the old and the new file while an archive is replaced] → accepted; the old file stays safe until the new one is complete.
- [The agent is killed or the computer crashes] → the part file and the large-object folders stay. The name `.part` shows that it is incomplete. The next run replaces the part file. If it uses the same folder for large objects, its start is refused once, without a question per file; the user chooses another folder or deletes the leftovers.
- [A driver does not end a running query when its connection is closed] → the preview already cancels this way; tested here with PostgreSQL only. With another driver the cancel would take until the query ends.
- [The browser crashes or closes the only window without asking] → the run is cancelled after the grace period. Accepted: closing the desktop also ends archiving.
- [Another program writes into a new column folder during the run] → its files are deleted with a cancelled run. The folder did not exist before, so this is unlikely.
- [Changes in `siard-cmd` and `siard-api` reach the desktop and the CLI] → they only close and delete more on failure; the database integration tests cover the normal path.
- [Every window asks before closing while a run is running] → accepted; the text comes from the browser and cannot explain more.
