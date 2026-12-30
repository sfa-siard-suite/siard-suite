# Design

## Context

See proposal.md for the motivation. What exists today:

- `ArchiveWizardLayout` renders the step indicator, the step and the action bar. A step registers one primary action (`usePrimaryAction`) and its own Back and Cancel (`useStepExit`).
- `/archive/preview/:previewId` follows the preview's event stream. A late subscriber gets the final state first, so after `ready` any page can learn the `archiveId` from the `previewId`.
- A ready preview is an archive in the registry. Its release closes the JDBC connection and deletes the temporary file. It is released by `DELETE`, a newer preview, shutdown or 30 minutes without a request.
- The user's password is not kept after the preview starts, so the held connection is the only way to archive without asking for it again.
- `useFileChooser` has the modes `folder` and `save` (with extension, suggested name and replace confirmation).
- Metadata editing has `ReasonedButton` (disabled look, focusable, tooltip).

Desktop reference: `archive-metadata-editor.fxml`, `ArchiveMetaDataEditorPresenter`, `ArchiveHandler.write`.

## Goals / Non-Goals

**Goals:**
- The follow-up change can start the archiving run from this page without changing its fields or layout.
- No new agent API: the page only reads.

**Non-Goals:**
- Passing the values to the agent, checking the large-object folder there, or turning it into a URI. The follow-up defines that request.
- Keeping entered values across a reload of the browser tab or a new preview.

## Decisions

### D1 Route and archive id
The page is `/archive/metadata/:previewId`, the fourth entry of `archiveSteps`. It follows the preview's event stream as the preview page does and takes the `archiveId` from `ready`, so a reload works. A preview that is still loading shows the same progress; failed, unknown and session states show the same messages. The part of `DatabasePreviewView` that maps the stream to these states is extracted and used by both pages, rather than copied.

Alternative: pass the `archiveId` in router state. Rejected: a second source for something the stream already answers.

### D2 Prefilled values
The fields start with the values of `GET /api/archives/{archiveId}`. As in the desktop, the placeholder `(...)` that siard-api writes for a missing mandatory value is shown as empty, for data owner and time of origin.

The values are taken once. The request is repeated when the window regains focus (React Query), and a repeated answer never overwrites what the user entered.

If the first request fails for another reason than 401 or 404, the page shows the existing message "The database structure could not be loaded." instead of an empty page. A later failure keeps the form, because its values are already there.

### D3 Where entered values live
`ArchiveWizardLayout` holds one metadata draft in React state, tagged with its `previewId`, and gives it to the step through context. The layout stays mounted between the steps, so the draft survives Back, Next and the browser's back and forward buttons. A draft of another preview is ignored. It holds only the values that differ from the prefilled ones, so the list in D10 needs nothing but the draft, and a value set back to its start is no longer listed.

The desktop loses the entered values here: its step chain builds the metadata page again on every visit and fills it from the archive. The web app keeps them, because the preview is where the user looks something up while filling in the form.

Alternatives: router state is tied to one history entry, so the browser's back button would bring back old values; browser storage would keep personal contact data longer than needed; storing it in the agent needs an API this change can do without.

The connection form's router state is passed along from the preview to this page and back, so the preview's own Back still fills in the connection form.

### D4 What stays open, and for how long
- **Held:** the preview's JDBC connection and its temporary archive. Loading the preview reads the tables in a transaction, which locks them against structural changes. That transaction ends once the structure is loaded (`JdbcPreviewLoader` rolls it back), so the open connection blocks nobody while the user fills in the form.
- **Idle timeout:** the same as on the preview page. The registry closes the archive, and with it the connection, after 30 minutes without a request. The page sends no requests to keep it open. Opening the page and returning to the window count as use, because the page requests the archive then; typing does not.
- **Other users of the archive meanwhile:** the page's own reload on window focus. It reads the archive file and never touches the JDBC connection.
- **Closing:** a confirmed Cancel sends `DELETE`. Back to the preview does not.

Metadata editing does keep its archive open while there are unsaved changes, but it holds only a file. Here an unattended window would hold a connection to the user's database without limit. Alternative: count typing as use, with a throttled request. Rejected: filling in the form rarely takes 30 minutes, and the entered values stay readable (D10).

If the preview was closed (idle timeout, or a newer preview in another window), the next request answers 404 and the page shows the entered values for copying (D10).

### D5 Mandatory fields
Data owner and time of origin are mandatory, as in the desktop and in `MetadataEdits.MANDATORY`. A value of only spaces counts as empty, as in metadata editing. The database name is mandatory too, but read-only and always set by the preview.

- Labels carry the mandatory asterisk.
- "Mandatory field" (`archive.edit.mandatory`) appears once the user leaves the field empty, not when the page opens.
- Archive database and Save metadata only are disabled with the tooltip "Fill in all mandatory fields." (`archive.edit.fillMandatory`), the same text as in metadata editing. The tooltip does not name the fields, for consistency.

A step can register an optional secondary action, shown as an outlined button to the left of the primary one. Both kinds get an optional `disabledReason`. The action bar renders both with the shared `ReasonedButton`, which behaves like a normal button without a reason. The other steps behave as before (Connect stays clickable and marks invalid fields); only the look of their buttons changes (D6).

### D6 Layout
```
 About the database                 Contact for questions
 Database name (read-only)          Your name (optional)
 Description (optional)             Contact details (optional)
 Data owner *
 Time of origin *

 Archiving options
 These options only apply to Archive database, not to Save metadata only.
 [ ] Store large objects in a separate folder
     Otherwise they are stored in the archive file.
     (checked: see D7)
 [ ] Archive views as tables

 [Back]  [Cancel]   [Save metadata only]  [Archive database]
```
The page uses the frame, form width (960 px), action bar and field components of the connection step in all its states. The two columns stack in a narrow window. The desktop's info tooltip on the contact details (future users with questions can reach you) becomes helper text below the field, together with the examples e-mail and phone number.

Field colours follow metadata editing and the desktop (`root.css` `.rendered-field:readonly`): a read-only field has the background `#f5f7fa` (`background.default`), an editable one white (`background.paper`), both with the field border. The colours come from the theme. Two consequences here:
- The wizard page itself has the background `#f5f7fa`, so the editable fields need their white background set explicitly, and the read-only database name shows as a frame in the page's colour.
- The database name is the only read-only field. The folder for large objects is a checkbox (D7).

"Archiving options" is a group of its own because both settings say how the database is archived, not who archived it. The line right below the title says what they apply to before the user sets them, and is always visible, unlike a tooltip. In the desktop, the views checkbox has no effect on "Save only metadata", but the folder is written into the file although no large objects are stored there; the follow-up must not write it.

Archive database is the contained button because it is the step's main action. "Save metadata only" instead of "Archive (only metadata)", which could suggest that the data was archived too.

The action bar is as wide as the step's content, and all its buttons have the archive page's style: Back and Cancel outlined, all in the desktop's button size. On the forms it lines up with the fields. On a ready preview, the structure and the action bar are one white card with a grey line between them, as on the archive page; the card fits the window and scrolls inside, so the buttons stay in view. Rejected: the form width on every step, because the buttons then stood below the wide card without lining up with anything.

### D7 Folder for large objects
A checkbox, like "Archive views as tables" below it. It has three states:
```
[ ] Store large objects in a separate folder
    Otherwise they are stored in the archive file.

[x] Store large objects in a separate folder
    The folder will be created next to the archive file.  [Choose another folder]
    (i) If you move the archive, move this folder with it. Do not rename the folder.

[x] Store large objects in a separate folder
    /mnt/share/lobs  [Change]  [Next to the archive file]
    (i) The archive stores this exact path. If you move or rename the folder,
        the archive no longer finds the large objects.
```
- **Next to the archive file is the default** (review feedback): choosing one folder for the large objects and then another for the archive is confusing and usually not wanted. Another folder is for an external or a network drive. Its chooser is the file chooser in folder mode, whose path field also accepts a pasted path; cancelling it changes nothing.
- **Hints:** the archive can refer to a folder next to it relatively (`../<name>/`), so both can be moved, but only together. Another folder is stored with its absolute path, which the web app cannot change later. Both hints are text with an info icon, not a tooltip, because this cannot be corrected after archiving. They appear only in the state they apply to, so the unchecked state stays short.
- Unchecking forgets another folder, so it has to be chosen again. The list of entered values (D10) keeps the name "Folder for large objects" and shows "Next to the archive file" or the path.
- The draft holds the folder's path, or `null` for next to the archive file; without an entry the large objects go into the archive file.
- The page cannot show the folder's name yet, because the target file is chosen afterwards. The follow-up defines the name and creates the folder.

Rejected: one new folder for the archive and its large objects, because the archive would then not be at the path the user chose, and the chooser's question about replacing a file would be about another path.

Tried before and rejected by the user: a read-only text field, because one can click into it but not type; and a label, button and path on one line, which looked cluttered. Letting the user type the path was rejected too: it needs checks and error messages that the chooser already has.

The page keeps the absolute path of another folder exactly as the agent returned it.

The help text "Otherwise they are stored in the archive file.", shown while the box is unchecked, says what happens without a folder: `siard-api` then writes each large object as a file in its table's folder inside the archive. The desktop does not say this.

The desktop lowercases the path (`ArchiveHandler.setExternalLobFolder`), which names a different folder on a case-sensitive file system, and passes the text to `new URI(...)`, which fails for a path with spaces. `siard-api` also refuses a plain absolute path such as `/data/LargeObjects` or `C:/Data`: it accepts only `file:/…` or a relative path starting with `../`. The follow-up must therefore build a `file:` URI from the path in the agent. (Checked by running `ArchiveHandler.setExternalLobFolder`.)

The page only remembers the folder. It opens, lists or writes nothing in it; only the file chooser lists folders, at the user's request.

### D8 Target file
Archive database and Save metadata only both open the file chooser in save mode, as both do in the desktop, with extension `.siard` and the name `<database name>.siard`. Characters that are not allowed in file names on Windows, macOS or Linux (`\ / : * ? " < > |`) are replaced by `_`, because a database name may contain them and the chooser refuses separators.

After a file is chosen, or the chooser is cancelled, the page stays as it is. The chosen path is not kept. Confirming the chooser's replace question changes nothing on disk. The user decided against a message, since the follow-up comes directly after and nothing is released in between.

### D9 Next on the preview
The preview registers Next only while the archive browser is shown, so not while loading, after a failure or when the preview is gone. It navigates to the metadata step and sends no request that changes anything.

### D10 Entered values when the preview is gone
When the preview or its archive answers 404 and the user has entered or changed something, the page replaces the form with a message (the connection to the database was closed; the values can be entered again after connecting again) and a read-only list of field and value, selectable for copying. This follows `LostArchive` in metadata editing. The list holds only what differs from the prefilled values, including the folder and the views checkbox. Without such values, only the message that the connection was closed appears. The preview page shows the same message. It names the connection, not the preview, because it also appears on the metadata page.

- The page sends no further archive request.
- The list itself is `ValueList`, taken out of `LostArchive` and used by both, so the two look the same.
- Back goes to the connection details with the connection form's state, not to the preview, which would only repeat the message. The action bar has neither Archive database nor Save metadata only.
- After a reload of the tab there is no draft, so only the message appears. A lost session (401) shows only the session message, as in metadata editing.

Alternative: carry the values over to the next preview. Rejected: it may be a different database, and an old description or data owner could go unnoticed into the wrong archive.

### Changed test assertions

| Existing assertion | Replacement |
|---|---|
| `DatabasePreviewView.test.tsx` "the preview step has Back and Cancel and no primary action": Back and Cancel only, while loading and when ready | "Next once the structure is shown": Back and Cancel while loading; Back, Cancel and Next when ready |
| `archiveSteps.test.ts` "declares implemented steps in workflow order": three steps | the same test with "Metadata" as the fourth step |
| `ArchiveWizardLayout.test.tsx` step titles in each language and without a session: three titles | the same tests with the fourth title |

`archiveSteps.test.ts` "resolves %s to step %i", `ArchiveWizardLayout.test.tsx` "marks the active and completed steps" and the 360 px test in `e2e/archive-wizard.spec.ts` are extended, and keep their existing cases. No backend test asserts the replaced behaviour.

## Risks / Trade-offs

- [The preview's timeout, the database server or a firewall closes the connection while the user fills in the form] → the page notices the timeout at its next request, for example when the window regains focus; a dropped connection is not noticed in this change, because nothing uses it. The follow-up must handle both when the run starts: a closed preview shows the entered values (D10).
- [Both actions appear to do nothing after the file is chosen] → accepted by the user; no release before the follow-up.
- [A user who stays on the form for more than 30 minutes without leaving the window has to connect again and copy the values over] → accepted by the user; rare, and nothing entered is lost.
- [A new preview in another window closes the earlier one and its connection. Once the follow-up archives over that connection, this rule would break a running archiving run] → not possible in this change, because nothing runs yet. The follow-up must keep the connection of a running archiving run open when another preview is started.
- [Four step titles in 360 px] → covered by the e2e test.
