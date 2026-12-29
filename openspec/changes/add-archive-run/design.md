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
| `POST` `{previewId, kind: "full" \| "metadata", path, metadata, storeLobsExternally, lobParentFolder?, replaceLobFolder?, viewsAsTables}` | 202 `{runId}` |
| `GET /{runId}` | the run: `previewId`, `dbName`, `kind`, `requestedPath`, `path`, `metadata`, options, `seen`, state, and once done the records per table and `writtenLobFolder`, the path of the folder with the large objects, if there is one. |
| `DELETE /{runId}` | 204; cancels a running run, changes nothing once it has ended |
| `PUT /{runId}/seen` | 204; the result was seen or dismissed |

How the entered values travel:

1. While the user fills in the form, the values are in the wizard's draft in the browser. The agent does not know them.
2. "Archive database" or "Save metadata only" sends the draft as `metadata`, with the options, in the `POST`.
3. The agent writes them into the archive and keeps them with the run.
4. After a cancel or a failure, "Back to metadata" reads them with `GET` and fills the draft again (D9).

The browser needs the agent's copy because leaving the wizard deletes the draft. The draft holds only values the user entered or changed; for the others the agent keeps what a new archive has, so nothing is missing in the file.

`requestedPath` is the file the user chose, the `path` of the `POST`. In the answer, `path` is the file that is written; it differs only if the chosen one could not be replaced (D4).

`storeLobsExternally` is the checkbox. `lobParentFolder` is another folder the user chose; without it the large objects go next to the archive file. `lobParentFolder` without `storeLobsExternally` is malformed.

Refusals of `POST`: 400 malformed; 404 unknown preview or one that is not ready; 409 with type `archive-run-running`, `lob-folder-exists` (detail: the path) or `target-open`; 422 with type `target-not-writable` or `lob-folder-not-writable`. The metadata page shows them, and its form stays as it is. For `lob-folder-exists` it asks whether to replace the folder and sends the same request again with `replaceLobFolder: true` (D7).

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
- The current table (shown during the run) and the records per table (shown in the result) are sent with `schema` and `table` as separate fields. A combined `schema.table` text couldn't be split reliably, because names can contain a dot themselves.
- The run frees or closes everything (D5) before it publishes a final state, so "Back to metadata" never waits for a lease.
- `table` is also sent in the phase `structure`, for a failure; the page does not show it there. Once all tables of a phase are read, `percent` is 100 and `table` is absent: a later failure belongs to no table.
- A cancel is checked for the last time before the rename (D4). After that, the run ends as `done`.

### D4 The target file
The archive is written to `<target>.part` next to the target. When it is closed, it is opened once read-only as a check and renamed to the target, atomically where the file system allows it. This is what "Save as" does; both use `PartFile` in `backend-core`, so the steps exist only once. The file chooser has already asked whether to replace an existing file. After a cancel or a failure the part file is deleted and an existing target has not been touched. The folder for large objects is written and replaced the same way (D7).

**A complete archive is never thrown away because the old one is in use.** Windows cannot replace a file, or rename a folder, that another program has open, and after hours of archiving this is noticed only at the end. If the existing target or its folder cannot be replaced, the run undoes the renames it has made and saves the new archive under the next free name, `mydb_2.siard` with `mydb_2_lobs`, for which neither a file nor a folder exists. The path in the archive is changed to match. The run is `done`, and the result says why the name differs. This also holds for "Save metadata only". If the free name cannot be written either, the run fails with `target-not-writable`, or with `lob-folder-not-writable` if it is the folder that cannot be renamed.

A part file left by a crash is replaced by the next run with the same target, as in "Save as".

Alternatives for a target in use: asking the user to rename the files by hand, which goes wrong easily because the archive names its folder; testing the rename at the start, which does not help if the file is opened later.

Alternative to the part file: write directly to the target and delete it on failure, like the export. Rejected: the export never replaces files, but here the user may have agreed to replace an older archive, which would be lost.

A target that is open in SIARD Suite is refused with 409, because Windows cannot replace an open file. The registry's `checkNotOpen` does this, and its existing check for "Save as" uses it too.

Closing in the right order matters on Windows, which cannot delete an open file. `PrimaryDataFromDb` closes the result set, the statement and the table's writer also when a table fails, and siard-api deletes the temporary large-object folder even if copying from it fails. `Archive.close()` closes the file also when writing the rest of the archive fails, so the incomplete file can be deleted. This is fixed in siard-api, so the CLI can delete it too; the caller gets the same error as before.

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
- `MetaDataFromDb` and `PrimaryDataFromDb` get an optional listener that is told each table they start, with its position and the number of tables, and when all are read. Both need it: reading the structure counts the rows of every table, so a missing permission shows there first. `Progress` stays as it is, because the desktop and other modules use it. The run remembers the table that was started last, because a database error often does not say which table was being read, and names it if the run fails.
- The records per table are read from the archive's metadata after the download, as in the desktop. siard-api sets them to the number it has written.
- A `DATALINK` value is read through its URL by `siard-cmd`, as in the desktop and the CLI. This is content the user's own database refers to and part of what is archived. **Decision:** unchanged here; the rule not to open what an archive refers to concerns reading archives.

### D7 Large objects in a separate folder
Every run creates its own folder, named after the archive file without `.siard`:
```
Archive file:             /data/mydb.siard

Next to the archive file: /data/mydb_lobs/library/book/cover/record0.bin
Another folder chosen:    /mnt/share/lobs/mydb_lobs/library/book/cover/record0.bin
```
- **In another folder too:** several archives can then use the same folder on a network drive without mixing their files, and replacing concerns only this archive's folder, never the one the user chose.
- **What the archive stores:** `../mydb_lobs/` for the folder next to it, which siard-api resolves against the archive's folder, so both can be moved together. For another folder it is the absolute `file:` URI. Both are encoded, so spaces and upper and lower case are kept. The desktop's way lowercases the path and fails for spaces. siard-api could not resolve a relative folder with encoded characters; this is fixed there, so that `../My%20Archive_lobs/` can be written and read.
- **Subfolders:** each top-level large-object column (the desktop's types: BLOB, CLOB, NCLOB, BINARY, VARBINARY) gets `<schema>/<table>/<column>/`. The names are made valid and unique with the export's `ExportNames`, which becomes public.
- **No large objects:** without such a column no folder is created and nothing is asked. siard-api keeps small values in the table's file, so a folder can also stay empty; it is then deleted at the end, and the result names none.

**Replacing an existing folder.** siard-api names the files `record0.bin`, `record1.bin` and so on for every archive and overwrites existing ones, so the run never writes into an existing folder.

1. `POST` answers 409 `lob-folder-exists` with the path, if the preview's structure has a large-object column (with "Archive views as tables" also in a view) and the folder exists.
2. The metadata page asks:
```
+------------------------------------------------------+
| Replace the folder for large objects?                |
|                                                      |
| /data/mydb_lobs already exists. When the archiving   |
| is done, this folder and everything in it will be    |
| deleted and replaced.                                |
|                                                      |
|                              [Cancel]  [Replace]     |
+------------------------------------------------------+
```
3. After Replace, the run starts. The old folder stays as it is until the new archive is complete.

**Writing and replacing.** As with the archive file (D4), the run writes to a part folder:
```
During the run:   mydb.siard         mydb_lobs/         old, untouched
                  mydb.siard.part    mydb_lobs.part/    new, incomplete

At the very end:  mydb_lobs/       -> mydb_lobs.old/    or the next free name
                  mydb_lobs.part/  -> mydb_lobs/
                  mydb.siard.part  -> mydb.siard
                  delete mydb_lobs.old/                 without following links
```
- siard-api writes to the folder the archive names. So this is the part folder until the last record is written; the final path is set before the archive is closed. The file on disk only ever contains the final path, because siard-api writes this information when it closes the archive.
- `ArchiveFiles` holds the names and the order of these steps, `LobFolder` the folder's name and what the archive stores. The renames are a bean of their own, `FileMoves`, so that a test can refuse one on every system.
- If the user agreed to replace the old folder but the new archive has stored no large object, the old folder is still deleted, because the archive it belonged to is replaced.
- After a cancel or a failure, only the part file and the part folder are deleted. Those left by a crash are replaced by the next run.
- If a rename fails, the free name of D4 is used. The same happens if `mydb_lobs` exists at the end without the user having been asked, because it appeared or the structure changed after the start: nothing is replaced without consent.
- If something that is not a folder has the name, the start is refused with `lob-folder-not-writable`; it is never replaced. A link to a folder counts as such too.

"Save metadata only" ignores the folder and the views option, asks nothing and writes no folder into the file, as the page says.

Alternatives: refusing an existing folder would stop everyone who archives the same database again. A numbered folder (`mydb_lobs_2`) would leave unused folders behind. Deleting the old folder before the run would lose it after a cancel. Renaming it before the run would leave the old archive without its large objects during the run and after a crash.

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

In place of a step there is nothing to cancel, so only Back is shown. It leads to the start page, because the steps before are blocked too.

When the run ends, the pages return to normal by the event. If the stream is refused, e.g. because the session has ended, the window forgets the run: it would never hear of its end.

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
 Folder for large objects
 /data/mydb_lobs
 (i) If you move the archive, move
     this folder with it. Do not
     rename the folder.
 [Show in file browser]

 done, but the old archive was in use
 (ok) Archive successful
 12 345 records archived
 (i) mydb.siard or its folder for large objects could not be
     replaced, for example because another program is using it.
     The new archive was saved under a different name.
 Storage location
 /data/mydb_2.siard

          [Open archive]  [[Home]]   [Back to metadata] [Open archive] [[Home]]

 [[ ]] = contained main action
```
- The actions of an ended run are grouped on the right, with the main action last, as in the other steps. So Home and "Back to metadata" change places after a failure.
- As in the desktop, Home is the main action of the result. After a failure it is "Back to metadata". The desktop offers only Home there.
- "Open archive" opens the written file like Open on the start page and goes to `/archives/{id}`. The desktop calls it "View archive"; the web app's word for this is "Open".
- The folder for large objects is shown only if the run stored any there. Its hint is the metadata page's: for a folder next to the archive file that both have to be moved together, for another folder that the archive stores its exact path. It has its own "Show in file browser", which opens the folder itself, as after an export; for a folder elsewhere, the archive file's button would lead to the wrong place.
- The page shows the note about the different name if `path` differs from `requestedPath` (D1), and takes the name of the old file, `mydb.siard`, from `requestedPath`.
- The list of tables scrolls inside a limited height, so the path and the buttons stay in view.
- Cancel asks with the wizard's dialog and texts. Confirming sends `DELETE`; until the run has ended, the page says "Cancelling…" and Cancel is disabled. Then it goes to the metadata page. If the run ends while the dialog is open, the dialog closes and the result is shown.
- **Refilling the draft:** when the page returns to the metadata page, it sets the wizard's draft from the run's `metadata` and options. The draft in React does not survive leaving the wizard, so without this the form would be empty. After a successful full run the draft is cleared.
- The connection form's values travel in the router state as today. If the user left the wizard during the run, they are gone. If the preview was closed as well, Back on the metadata page then cannot open the filled-in connection form (`/archive/connection`) and opens the wizard's first page (`/archive`, saved connections) instead, as it already does without these values.
- A step can hide the frame's Back and Cancel, and give its own confirmed Cancel that stays on the page. The other steps behave as before.
- **Which values win:** the draft is set from the run as soon as the run page shows the run, so the browser's back button works too. A draft of the same preview that is still there is kept, because the user may have changed it after the failure.
- **No table to name:** between the last table and the end of the run, the page says "Completing the archive file"; before the first one, "Reading the records".
- **No run to show** (unknown run, missing session, failed request): the page shows the message with Home as the only action.
- **Five step titles at 360 px:** they no longer fit next to each other in de, fr and it. On narrow windows the titles are smaller and long words are hyphenated.
- **Counts:** the result has "Records archived: 12,345" and a table with the columns "Table" and "Records" instead of "1 200 records" on every line. This avoids "1 records" without plural forms in four languages.
- **Files:** `ArchiveRunView` follows the run (`useArchiveRun`) and shows `ArchiveRunProgress`, `ArchiveRunResult` or `ArchiveRunFailure`. The action bar gets a third action next to the primary and secondary one, for the result of "Save metadata only".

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
- The end of a run is announced to screen readers once (`role="status"`); the percentages are not. A window announces only a run it saw running, so a reload does not repeat it; a cancelled run is not announced.

Alternative: no indicator, and leaving asks and cancels as in the desktop. Rejected with the user: a long run would bind them to the page.

### D11 Leaving and exiting
Inside the app nothing asks, because nothing is lost. While a run is running, every window asks through the browser before it is closed or reloaded; the page cannot tell which window is the last.

- **Reload:** the window connects again within the agent's grace period (20 seconds), so the run goes on.
- **Last window closed for longer than that:** the agent exits, as today, and the run is cancelled and its files deleted. The agent does not finish the run first.

On exit, `ArchiveRuns` observes the shutdown before the registry does, cancels the run, closes the connection so that a long query ends at once, and waits for the clean-up up to the lock timeout.

Alternative: let the agent finish the run without a window. Rejected: a process without a window that holds a database connection cannot be seen or stopped by the user.

### D12 Cancel during a long query
Cancel first asks the run to stop at the next point where it checks: after a record or a table. The connection then stays open, and the user can try again without the password.

If the run is still reading from the database 10 seconds later, for example because the database is still preparing a result, the agent closes the connection. Once the reading has ended (`TableListener.readingEnded`), the connection stays open however long the clean-up takes: a table can have written many files for its large objects. These are deleted, not copied into the archive that is given up (`TableRecordRetainer.discard`). It uses `Connection.abort`, because with some drivers `close` waits for the running query; a driver without `abort` gets `close`. The run ends as cancelled, and the user has to connect again; the metadata page lists the entered values. The files are deleted in both cases, and the database is only read, so nothing in it can be left half-done.

### D13 Failure reasons
Driver messages can repeat connection properties, so neither the API nor the log contains them, as with the preview. The run classifies the failure:

| `problem` | When |
|---|---|
| `connection-lost` | SQLState class 08, or the connection is no longer valid |
| `access-denied` | SQLState 42501 or the vendors' codes for a missing permission |
| `disk-full` | an I/O error, and the disk of the target, of the folder for large objects or of the temporary folder has less than 10 MB left |
| `target-not-writable` | the part file cannot be created, written or renamed |
| `lob-folder-not-writable` | the folder for large objects cannot be created or written |
| `other` | anything else |

The reason is determined before the files are deleted, because that frees the space. The two "not writable" reasons are recognised by the path the failure names, or else by whether the file and its folder can be written; messages depend on the system's language.

The page names the reason and the table. For `other` it refers to the log file, which has the exception's class, SQLState and table.

### Changed test assertions

| Existing assertion | Replacement |
|---|---|
| `ArchiveMetadataView.test.tsx` "%s asks for the target file": after choosing, the form stays and only `GET` requests were sent | the same test up to the chooser's suggested name; then "Archive database starts a run" and "Save metadata only starts a run": one `POST` with the draft, and the route is the run page. That the form keeps its values is asserted in "The agent refuses the start" |
| `ArchiveMetadataView.test.tsx` `expectFolder()`, used by "Chosen folder is shown with its path" and others: the hint for another folder, word by word | the same check with the new hint, which adds that a folder for this archive is created there |
| `archiveSteps.test.ts` "declares implemented steps in workflow order": four steps | the same test with "Archiving" as the fifth step |
| `ArchiveWizardLayout.test.tsx` step titles in each language and without a session: four titles | the same tests with the fifth title |

`archiveSteps.test.ts` "resolves %s to step %i", `EventStreamTest` and the 360 px tests in `e2e/archive-wizard.spec.ts` are extended and keep their cases. "Entered values are not sent" stays valid: it does not activate an action.

### Deviations from the desktop
To be added to `docs/sad/web-app-differences-from-desktop.md`: progress names the table; cancel and failure leave no file; large objects go into a folder named after the archive file, and an existing one is replaced only after a confirmation (the desktop writes directly into the folder the user typed and overwrites existing files without asking); folder names keep their case; leaving does not cancel, with the header indicator; "Save metadata only" shows a result; failure offers "Back to metadata"; "Open archive" instead of "View archive"; one run at a time; the connection is closed after success.

## Risks / Trade-offs

- [A long transaction on a busy database] → same as in the desktop; it ends with the run.
- [The connection breaks during a run of hours] → the run fails with a clear reason and starts from the beginning on the next try. Continuing is out of scope.
- [The disk needs room for the old and the new file while an archive is replaced] → accepted; the old file stays safe until the new one is complete.
- [The agent is killed or the computer crashes] → the part file and the part folder stay. The name `.part` shows that they are incomplete. An archive that was to be replaced and its folder are unchanged. The next run with the same target replaces the leftovers. Only a crash during the renames at the end, which take a moment, can leave the old folder as `mydb_lobs.old`.
- [A driver does not end a running query when its connection is closed] → the preview already cancels this way; tested here with PostgreSQL only. With another driver the cancel would take until the query ends.
- [The temporary folder's disk fills up while a table with large objects is read] → siard-api deletes its temporary files before the run sees the failure, so the disk has space again and the reason is `other` instead of `disk-full`. This concerns only large objects stored in the archive file. Accepted: fixing it means changing siard-api or siard-cmd, which the desktop and the CLI use too.
- [The browser crashes or closes the only window without asking] → the run is cancelled after the grace period. Accepted: closing the desktop also ends archiving.
- [Another program writes into the new folder during the run] → its files are deleted with a cancelled run. The run has just created the folder, so this is unlikely.
- [A replaced folder contains files that are not large objects] → they are deleted with it. The question names the folder and says that everything in it is deleted.
- [An archive is replaced, but the new one has its large objects in another folder or in the file, or only the metadata is saved] → the old archive's `mydb_lobs` next to it stays, although no archive uses it any more. Accepted: the app deletes a folder only if the user has agreed, and it asks only about the place where the new folder will be. The new archive is not affected.
- [The old folder was renamed but cannot be deleted, because another program has just opened a file in it] → it stays as `mydb_lobs.old`, and the log names the path. The run's result does not change.
- [siard-api takes the place to write to from the path stored in the archive] → the path is changed before closing, and again for a free name. `ExternalLobFolderTest` in siard-api confirms that both work.
- [Fixing how siard-api reads relative folders reaches the desktop and the CLI] → only relative folders with encoded characters change. With a space (`%20`), writing and reading failed before and now work. If the folder's name itself contains `#`, `?` or text like `%20`, the CLI stored the large objects in a wrong place and read them from there; now it uses the folder the archive names. Accepted: in an existing archive of this kind, the large objects are not found until they are moved into the named folder. siard-api does not look in the old place too, because it would then read from a folder the archive does not name.
- [Changes in `siard-cmd` and `siard-api` reach the desktop and the CLI] → they only close and delete more on failure; the database integration tests cover the normal path. Because a failed archive can now be closed, the file the CLI left behind would open like a complete one. So the CLI now deletes it.
- [A view that cannot be read is left out of the archive, and `MetaDataFromDb` logs the driver's message for it] → accepted. This is not a failure of the run (D13), and the preview, the desktop and the CLI use the same code: their users see the reason only in this message. It comes from a query on the open connection, not from connecting, so it is unlikely to repeat connection properties.
- [Every window asks before closing while a run is running] → accepted; the text comes from the browser and cannot explain more.

## Suggested follow-ups

1. **Name the views that were left out:** a view that cannot be read is missing from the archive, and only the log says so, as in the desktop. The result page (and the preview) could list these views.
