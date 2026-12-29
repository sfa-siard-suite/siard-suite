import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { focusManager } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/client";
import en from "../../i18n/en.json";
import {
  archiveHandler,
  type BrowserOptions,
  type Handler,
  mockApi,
  renderBrowser,
  type Sent,
} from "../../test/archive";
import { advanceTime } from "../../test";
import { SAMPLE_TABLES, SAMPLE_VIEWS } from "../../test/tablesAndViews";
import { SAMPLE_ROUTINES, SAMPLE_TYPES } from "../../test/typesAndRoutines";
import { theme } from "../../theme";
import {
  ARCHIVE_CHANGED,
  ARCHIVE_NOT_REOPENED,
  type DraftControls,
  KEEP_ALIVE_MS,
  type SaveAsTarget,
} from "./ArchiveEditor";
import { TARGET_OPEN } from "./SaveDialogs";

/**
 * Spec archive-metadata-editing: the editable fields, their look, the draft, the action bar and the save dialogs
 * (design D1-D3, D7, D9-D11, D13, D15, D16 of the change edit-archive-metadata).
 */

const BASE = "/api/archives/a1";
const edit = en.archive.edit;
const DB_DESCRIPTION = en.archive.metadata.description;
const DB_NAME = `${en.archive.metadata.dbName} *`;
const TABLE_DESCRIPTION = en.archive.table.field.description;

/**
 * An archive like sample.siard that answers saves with `onSave`. A successful save stores only these changes, so
 * the pages show them afterwards:
 * - a database field (path `""`) goes into the archive metadata;
 * - the description of the first table (path `/schemas/0/tables/0`) goes into that table.
 * Every other change is answered with `onSave`'s answer but not stored. A successful save also moves the revision
 * to `r2`; `revision`, if given, answers the revision instead, on each request.
 */
function editableArchive({
  metadata = {},
  revision,
  onSave = () => [200, { revision: "r2" }],
}: {
  metadata?: Record<string, unknown>;
  revision?: () => string;
  onSave?: (sent: Sent) => [number, unknown] | Promise<[number, unknown]>;
} = {}) {
  let saved: Record<string, unknown> = { ...metadata };
  const tables = SAMPLE_TABLES.map((table) => ({ ...table }));
  const handler: Handler = async (path, query, sent) => {
    if (path === `${BASE}/metadata` && sent?.method === "POST") {
      const answer = await onSave(sent);
      if (answer[0] === 200) {
        const { changes } = sent.body as {
          changes: { path: string; field: string; value: string }[];
        };
        for (const change of changes) {
          if (change.path === "") {
            saved = { ...saved, [change.field]: change.value };
          } else if (change.path === "/schemas/0/tables/0") {
            tables[0] = { ...tables[0], description: change.value };
          }
        }
        saved = { ...saved, revision: "r2" };
      }
      return answer;
    }
    return archiveHandler({
      tables,
      views: SAMPLE_VIEWS,
      types: SAMPLE_TYPES,
      routines: SAMPLE_ROUTINES,
      metadata: revision ? { ...saved, revision: revision() } : saved,
    })(path, query);
  };
  return mockApi(handler);
}

/** Renders the browser with editing and a button row that shows the draft's actions. */
function renderEditing(below = "", options: BrowserOptions = {}) {
  const onUnauthorized = vi.fn();
  const controls: { current?: DraftControls } = {};
  renderBrowser(below, onUnauthorized, {
    editing: true,
    renderActions: (actions, current) => {
      controls.current = current;
      return (
        <div role="group" aria-label="row">
          {actions}
        </div>
      );
    },
    ...options,
  });
  return { onUnauthorized, controls };
}

function row() {
  return screen.getByRole("group", { name: "row" });
}

function change(name: string, value: string) {
  fireEvent.change(screen.getByRole("textbox", { name }), {
    target: { value },
  });
}

/** The `<dt>` of the field labelled `label`. */
function labelOf(label: string) {
  return screen.getByText(label, { selector: "dt" });
}

function saveAsTarget(save: SaveAsTarget["save"]): SaveAsTarget {
  return {
    choose: vi.fn(async () => "/home/u/b.siard"),
    save: vi.fn(save),
    onSaved: vi.fn(),
  };
}

type Requests = (URL & { method?: string })[];

const posts = (requests: Requests) =>
  requests.filter((request) => request.method !== "GET");

/**
 * Advances the fake clock by the keep-alive interval and returns how many requests of the archive were sent
 * meanwhile. Needs `vi.useFakeTimers` from the start of the test.
 */
async function keepAliveRequests(requests: Requests) {
  const archive = () =>
    requests.filter((request) => request.pathname === BASE).length;
  const before = archive();
  await advanceTime(KEEP_ALIVE_MS);
  await advanceTime(0);
  return archive() - before;
}

describe("editable metadata fields", () => {
  it("makes exactly the database's editable fields inputs, mandatory ones with *", async () => {
    editableArchive();
    renderEditing();

    expect(await screen.findByRole("textbox", { name: DB_NAME })).toHaveValue(
      "Sample Database",
    );
    const names = screen
      .getAllByRole("textbox")
      .map((input) => input.getAttribute("aria-label"));
    const m = en.archive.metadata;
    expect(names).toEqual([
      DB_NAME,
      m.description,
      `${m.dataOwner} *`,
      `${m.dataOriginTimespan} *`,
      m.archiver,
      m.archiverContact,
    ]);
    // read-only fields keep their framed value
    expect(labelOf(m.archivalDate).nextElementSibling?.tagName).toBe("DD");
    expect(labelOf(m.version).nextElementSibling).toHaveStyle({
      backgroundColor: theme.palette.background.default,
    });
  });

  it.each([
    ["/schemas/0", [en.archive.schema.field.description]],
    ["/schemas/0/tables/0", [TABLE_DESCRIPTION]],
    [
      "/schemas/0/tables/0/columns/0",
      [en.archive.column.field.mimeType, en.archive.column.field.description],
    ],
    [
      "/schemas/0/views/0",
      [en.archive.view.field.query, en.archive.view.field.description],
    ],
    [
      "/schemas/0/views/0/columns/0",
      [en.archive.column.field.mimeType, en.archive.column.field.description],
    ],
    ["/schemas/0/types/1", [en.archive.type.field.description]],
    [
      "/schemas/0/types/1/attributes/0",
      [en.archive.attribute.field.description],
    ],
    [
      "/schemas/0/routines/0",
      [en.archive.routine.field.body, en.archive.routine.field.description],
    ],
    [
      "/schemas/0/routines/0/parameters/0",
      [en.archive.parameter.field.description],
    ],
  ])("on %s makes %j editable", async (below, expected) => {
    editableArchive();
    renderEditing(below);

    await screen.findByRole("textbox", { name: expected[0] });
    expect(
      screen
        .getAllByRole("textbox")
        .map((input) => input.getAttribute("aria-label")),
    ).toEqual(expected);
  });

  it("marks a changed field and unmarks it when changed back", async () => {
    editableArchive();
    renderEditing();
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });

    change(DB_DESCRIPTION, "new");

    expect(
      within(labelOf(DB_DESCRIPTION)).getByRole("img", {
        name: edit.changed,
      }),
    ).toBeInTheDocument();
    const input = screen.getByRole("textbox", { name: DB_DESCRIPTION });
    expect(input.closest(".MuiInputBase-root")).toHaveStyle({
      borderWidth: "2px",
      borderColor: theme.palette.primary.main,
    });
    expect(
      screen
        .getByRole("textbox", { name: DB_NAME })
        .closest(".MuiInputBase-root"),
    ).toHaveStyle({ backgroundColor: theme.palette.background.paper });

    change(DB_DESCRIPTION, "SIARD File generated using the SIARD API");

    expect(
      screen.queryByRole("img", { name: edit.changed }),
    ).not.toBeInTheDocument();
    expect(input.closest(".MuiInputBase-root")).toHaveStyle({
      borderWidth: "1px",
      borderColor: theme.palette.border.field,
    });
  });

  it("blocks Save and Save as while a mandatory field is empty", async () => {
    const requests = editableArchive();
    renderEditing("", { saveAs: saveAsTarget(async () => "a2") });
    await screen.findByRole("textbox", { name: DB_NAME });

    change(DB_NAME, "  ");

    expect(screen.getByText(edit.mandatory)).toBeInTheDocument();
    for (const name of [en.button.save, edit.saveAs]) {
      const button = within(row()).getByRole("button", { name });
      expect(button).toHaveAttribute("aria-disabled", "true");
      fireEvent.click(button);
      fireEvent.mouseOver(button);
      expect(await screen.findByRole("tooltip")).toHaveTextContent(
        edit.fillMandatory,
      );
      fireEvent.mouseLeave(button);
      await waitFor(() =>
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument(),
      );
      // keyboard focus shows the same tooltip
      act(() => button.focus());
      fireEvent.focus(button);
      expect(await screen.findByRole("tooltip")).toHaveTextContent(
        edit.fillMandatory,
      );
      expect(button).toHaveAccessibleDescription(edit.fillMandatory);
      act(() => button.blur());
      fireEvent.blur(button);
      await waitFor(() =>
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument(),
      );
    }
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(posts(requests)).toEqual([]);

    change(DB_NAME, "Filled again");

    expect(screen.queryByText(edit.mandatory)).not.toBeInTheDocument();
    for (const name of [en.button.save, edit.saveAs]) {
      expect(within(row()).getByRole("button", { name })).not.toHaveAttribute(
        "aria-disabled",
      );
    }
  });

  it("shows a SIARD 1.0 archive read-only with a note", async () => {
    editableArchive({ metadata: { formatEditable: false, version: "1.0" } });
    renderEditing();

    expect(await screen.findByText(edit.siard10)).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("shows none of the editing fields as metadata", async () => {
    editableArchive({ metadata: { revision: "rev-4711" } });
    renderBrowser("");

    await screen.findByText("Sample Database", { selector: "dd" });
    for (const text of [/formatEditable/i, /fileWritable/i, /rev-4711/]) {
      expect(screen.queryByText(text)).not.toBeInTheDocument();
    }
    expect(document.body).not.toHaveTextContent(
      /rev-4711|formatEditable|fileWritable/i,
    );
  });

  it("shows no input and no note without editing", async () => {
    editableArchive({ metadata: { formatEditable: false } });
    renderBrowser("");

    await screen.findByText("Sample Database", { selector: "dd" });
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText(edit.siard10)).not.toBeInTheDocument();
  });
});

describe("one draft per open archive", () => {
  it("keeps the draft across pages and marks the tree", async () => {
    const requests = editableArchive();
    renderEditing("/schemas/0/tables/0");
    await screen.findByRole("textbox", { name: TABLE_DESCRIPTION });

    change(TABLE_DESCRIPTION, "changed table");
    fireEvent.click(screen.getByRole("link", { name: /^Sample Database/ }));
    await screen.findByRole("textbox", { name: DB_NAME });
    fireEvent.click(screen.getByRole("link", { name: /^TSIMPLE/ }));

    expect(
      await screen.findByRole("textbox", { name: TABLE_DESCRIPTION }),
    ).toHaveValue("changed table");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    for (const name of [
      /^TSIMPLE/,
      /^Tables \(2\)/,
      /^SampleSchema/,
      /^Schemas \(1\)/,
      /^Sample Database/,
    ]) {
      expect(
        within(screen.getByRole("link", { name })).getByRole("img", {
          name: edit.changed,
        }),
      ).toBeInTheDocument();
    }
    expect(
      within(screen.getByRole("link", { name: /^TCOMPLEX/ })).queryByRole(
        "img",
      ),
    ).not.toBeInTheDocument();
    expect(posts(requests)).toEqual([]);
  });

  it("requests the archive every 10 minutes while there are changes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const requests = editableArchive();
    renderEditing();
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });

    expect(await keepAliveRequests(requests)).toBe(0);

    change(DB_DESCRIPTION, "new");
    expect(await keepAliveRequests(requests)).toBe(1);
    expect(await keepAliveRequests(requests)).toBe(1);
  });
});

describe("action bar", () => {
  it("shows the count and the actions, and Discard restores and stops the keep-alive", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const requests = editableArchive();
    renderEditing("", { saveAs: saveAsTarget(async () => "a2") });
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    expect(row()).toBeEmptyDOMElement();

    change(DB_DESCRIPTION, "new");
    change(en.archive.metadata.archiver, "someone");

    expect(row()).toHaveTextContent("Changed fields: 2");
    expect(
      within(row())
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual([edit.discard, edit.saveAs, en.button.save]);
    expect(
      within(row()).getByRole("button", { name: en.button.save }),
    ).toHaveClass("MuiButton-contained");

    fireEvent.click(within(row()).getByRole("button", { name: edit.discard }));

    expect(screen.getByRole("textbox", { name: DB_DESCRIPTION })).toHaveValue(
      "SIARD File generated using the SIARD API",
    );
    expect(screen.queryByRole("img", { name: edit.changed })).toBeNull();
    expect(row()).toBeEmptyDOMElement();
    expect(await keepAliveRequests(requests)).toBe(0);
  });

  it("offers Discard and Save only without Save as", async () => {
    editableArchive();
    renderEditing();
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });

    change(DB_DESCRIPTION, "new");

    expect(
      within(row())
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual([edit.discard, en.button.save]);
  });
});

describe("Save", () => {
  it("asks before overwriting, then saves, shows the saved value and stops the keep-alive", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const requests = editableArchive();
    renderEditing();
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "new");

    fireEvent.click(
      within(row()).getByRole("button", { name: en.button.save }),
    );
    const dialog = screen.getByRole("dialog", {
      name: "Overwrite sample.siard?",
    });
    expect(dialog).not.toHaveTextContent("SIARD 2.1");
    expect(posts(requests)).toEqual([]);

    fireEvent.click(
      within(dialog).getByRole("button", { name: edit.overwrite.confirm }),
    );

    await waitFor(() => expect(row()).toBeEmptyDOMElement());
    expect(posts(requests)).toHaveLength(1);
    expect(screen.getByRole("textbox", { name: DB_DESCRIPTION })).toHaveValue(
      "new",
    );
    expect(screen.queryByRole("img", { name: edit.changed })).toBeNull();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await keepAliveRequests(requests)).toBe(0);
  });

  it("sends the revision and the changes", async () => {
    const sent: unknown[] = [];
    editableArchive({
      onSave: ({ body }) => {
        sent.push(body);
        return [200, { revision: "r2" }];
      },
    });
    renderEditing();
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "new");

    fireEvent.click(
      within(row()).getByRole("button", { name: en.button.save }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: edit.overwrite.confirm }),
    );

    await waitFor(() =>
      expect(sent).toEqual([
        {
          revision: "r1",
          changes: [{ path: "", field: "description", value: "new" }],
        },
      ]),
    );
  });

  it("sends the revision the changed values came from, also after a reload brought a newer one", async () => {
    const sent: unknown[] = [];
    let revision = "r1";
    const requests = editableArchive({
      revision: () => revision,
      onSave: ({ body }) => {
        sent.push((body as { revision: string }).revision);
        return [409, { status: 409, type: ARCHIVE_CHANGED }];
      },
    });
    renderEditing();
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "new");
    const loads = () => requests.filter((r) => r.pathname === BASE).length;
    const before = loads();
    // another tab saved, and this tab reloads the archive when it gets the focus again
    revision = "r9";
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(loads()).toBeGreaterThan(before));

    fireEvent.click(
      within(row()).getByRole("button", { name: en.button.save }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: edit.overwrite.confirm }),
    );

    expect(
      await screen.findByRole("dialog", { name: edit.conflict.title }),
    ).toBeInTheDocument();
    expect(sent).toEqual(["r1"]);
  });

  it("warns about the SIARD 2.1 upgrade, and Cancel sends nothing", async () => {
    const requests = editableArchive({ metadata: { version: "2.1" } });
    renderEditing();
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "new");

    fireEvent.click(
      within(row()).getByRole("button", { name: en.button.save }),
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("SIARD 2.2");
    expect(dialog).toHaveTextContent("Save as");
    fireEvent.click(
      within(dialog).getByRole("button", { name: en.button.cancel }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(posts(requests)).toEqual([]);
    expect(screen.getByRole("textbox", { name: DB_DESCRIPTION })).toHaveValue(
      "new",
    );
  });

  it("disables Save for a file that cannot be written, with a tooltip on hover and focus", async () => {
    const requests = editableArchive({ metadata: { fileWritable: false } });
    renderEditing("", { saveAs: saveAsTarget(async () => "a2") });
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "new");

    const save = within(row()).getByRole("button", { name: en.button.save });
    expect(save).toHaveAttribute("aria-disabled", "true");
    expect(
      within(row()).getByRole("button", { name: edit.saveAs }),
    ).not.toHaveAttribute("aria-disabled");
    fireEvent.click(save);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.mouseOver(save);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      edit.notWritable,
    );
    fireEvent.mouseLeave(save);
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());

    act(() => save.focus());
    fireEvent.focus(save);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      edit.notWritable,
    );
    expect(save).toHaveAccessibleDescription(edit.notWritable);
    expect(posts(requests)).toEqual([]);
  });

  it("shows Saving… until the answer, and Escape does not close it", async () => {
    let answer: (value: [number, unknown]) => void = () => {};
    editableArchive({
      onSave: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    renderEditing();
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "new");
    fireEvent.click(
      within(row()).getByRole("button", { name: en.button.save }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: edit.overwrite.confirm }),
    );

    const saving = await screen.findByRole("dialog", { name: edit.saving });
    expect(saving).not.toHaveTextContent(edit.savingCopy);
    fireEvent.keyDown(saving, { key: "Escape" });
    expect(screen.getByRole("dialog", { name: edit.saving })).toBeVisible();

    answer([500, { status: 500, cause: "other", detail: "disk error 5" }]);

    const error = await screen.findByRole("dialog", {
      name: edit.error.title,
    });
    expect(error).toHaveTextContent("An error occurred: disk error 5");
    fireEvent.click(within(error).getByRole("button", { name: en.button.ok }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("textbox", { name: DB_DESCRIPTION })).toHaveValue(
      "new",
    );
    expect(row()).toHaveTextContent("Changed fields: 1");
  });

  it.each([
    [422, "read-only", edit.error.cause["read-only"]],
    [500, "in-use", edit.error.cause["in-use"]],
    [500, "disk-full", edit.error.cause["disk-full"]],
    [500, "missing", edit.error.cause.missing],
    [422, undefined, edit.error.unknown],
    [400, undefined, edit.error.unknown],
  ])(
    "shows a %i with cause %s in the error dialog",
    async (status, cause, message) => {
      editableArchive({ onSave: () => [status, { status, cause }] });
      renderEditing();
      await screen.findByRole("textbox", { name: DB_DESCRIPTION });
      change(DB_DESCRIPTION, "new");
      fireEvent.click(
        within(row()).getByRole("button", { name: en.button.save }),
      );
      fireEvent.click(
        screen.getByRole("button", { name: edit.overwrite.confirm }),
      );

      const error = await screen.findByRole("dialog", {
        name: edit.error.title,
      });
      expect(error).toHaveTextContent(message);
      fireEvent.click(
        within(error).getByRole("button", { name: en.button.ok }),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(screen.getByRole("textbox", { name: DB_DESCRIPTION })).toHaveValue(
        "new",
      );
    },
  );

  it("shows the conflict dialog for a changed file, and Discard and reload shows the file's values", async () => {
    let conflict = true;
    const requests = editableArchive({
      onSave: () =>
        conflict
          ? [409, { status: 409, type: ARCHIVE_CHANGED }]
          : [200, { revision: "r2" }],
    });
    renderEditing("", { saveAs: saveAsTarget(async () => "a2") });
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "mine");
    fireEvent.click(
      within(row()).getByRole("button", { name: en.button.save }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: edit.overwrite.confirm }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: edit.conflict.title,
    });
    expect(dialog).toHaveTextContent(edit.conflict.saveAs);
    expect(
      within(dialog)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual([en.button.cancel, edit.discardAndReload, edit.saveAs]);
    // the dialog hides the page from the accessibility tree
    expect(
      screen.getByRole("textbox", { name: DB_DESCRIPTION, hidden: true }),
    ).toHaveValue("mine");
    conflict = false;
    const archiveRequests = requests.filter((r) => r.pathname === BASE).length;

    fireEvent.click(
      within(dialog).getByRole("button", { name: edit.discardAndReload }),
    );

    await waitFor(() =>
      expect(
        requests.filter((r) => r.pathname === BASE).length,
      ).toBeGreaterThan(archiveRequests),
    );
    expect(screen.getByRole("textbox", { name: DB_DESCRIPTION })).toHaveValue(
      "SIARD File generated using the SIARD API",
    );
    expect(row()).toBeEmptyDOMElement();
  });

  it("shows the session warning when the save is answered 401", async () => {
    editableArchive({ onSave: () => [401, { status: 401 }] });
    const { onUnauthorized } = renderEditing();
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "new");
    fireEvent.click(
      within(row()).getByRole("button", { name: en.button.save }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: edit.overwrite.confirm }),
    );

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(row()).toBeEmptyDOMElement();
  });
});

describe("lost archive", () => {
  it("lists every unsaved change after a save that damaged the file, and sends no further request", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const requests = editableArchive({
      onSave: () => [
        500,
        { status: 500, type: ARCHIVE_NOT_REOPENED, cause: "disk-full" },
      ],
    });
    const { controls } = renderEditing("/schemas/0/tables/0");
    await screen.findByRole("textbox", { name: TABLE_DESCRIPTION });
    change(TABLE_DESCRIPTION, "table text");
    fireEvent.click(screen.getByRole("link", { name: /^Sample Database/ }));
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "db text");
    fireEvent.click(
      within(row()).getByRole("button", { name: en.button.save }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: edit.overwrite.confirm }),
    );

    const error = await screen.findByRole("dialog", {
      name: edit.error.title,
    });
    expect(error).toHaveTextContent(edit.error.damaged);
    expect(error).toHaveTextContent(edit.error.cause["disk-full"]);
    fireEvent.click(within(error).getByRole("button", { name: en.button.ok }));

    expect(await screen.findByText(edit.lost.damaged)).toBeInTheDocument();
    const list = screen.getByLabelText(edit.lost.changes);
    expect(list).toHaveTextContent(`Sample Database > ${DB_DESCRIPTION}`);
    expect(list).toHaveTextContent("db text");
    expect(list).toHaveTextContent(
      `SampleSchema > TSIMPLE > ${TABLE_DESCRIPTION}`,
    );
    expect(list).toHaveTextContent("table text");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(row()).toBeEmptyDOMElement();
    expect(controls.current?.lost).toBe("damaged");
    const count = requests.length;
    expect(await keepAliveRequests(requests)).toBe(0);
    expect(requests).toHaveLength(count);
  });

  it("lists the draft when the archive was closed elsewhere, without a save", async () => {
    let open = true;
    const requests = mockApi(async (path, query, sent) =>
      !open && path === BASE
        ? [404, { status: 404 }]
        : archiveHandler({
            tables: SAMPLE_TABLES,
            views: SAMPLE_VIEWS,
            types: SAMPLE_TYPES,
            routines: SAMPLE_ROUTINES,
          })(path, query, sent),
    );
    const { controls } = renderEditing();
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "db text");
    // another tab closes the archive; this window gets the focus again
    open = false;
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    expect(await screen.findByText(edit.lost.notOpen)).toBeInTheDocument();
    expect(screen.getByLabelText(edit.lost.changes)).toHaveTextContent(
      `Sample Database > ${DB_DESCRIPTION}`,
    );
    expect(screen.getByLabelText(edit.lost.changes)).toHaveTextContent(
      "db text",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(controls.current?.lost).toBe("notOpen");
    expect(row()).toBeEmptyDOMElement();
    // the other reloads of the first focus may still be answered; only later requests count
    await new Promise((resolve) => setTimeout(resolve, 100));
    const count = requests.length;
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(requests).toHaveLength(count);
  });

  it("says the archive is no longer open after a 404", async () => {
    editableArchive({ onSave: () => [404, { status: 404 }] });
    renderEditing();
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "db text");
    fireEvent.click(
      within(row()).getByRole("button", { name: en.button.save }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: edit.overwrite.confirm }),
    );

    const error = await screen.findByRole("dialog", {
      name: edit.error.title,
    });
    expect(error).toHaveTextContent(edit.error.notOpen);
    fireEvent.click(within(error).getByRole("button", { name: en.button.ok }));

    expect(await screen.findByText(edit.lost.notOpen)).toBeInTheDocument();
    expect(screen.getByLabelText(edit.lost.changes)).toHaveTextContent(
      "db text",
    );
  });
});

describe("Save as", () => {
  it("shows Saving… with the copy hint until the answer, and nothing behind it can be used", async () => {
    let answer: (id: string) => void = () => {};
    const target = saveAsTarget(
      () =>
        new Promise<string>((resolve) => {
          answer = resolve;
        }),
    );
    editableArchive();
    renderEditing("", { saveAs: target });
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "new");

    fireEvent.click(within(row()).getByRole("button", { name: edit.saveAs }));

    const saving = await screen.findByRole("dialog", { name: edit.saving });
    expect(saving).toHaveTextContent(edit.savingCopy);
    fireEvent.keyDown(saving, { key: "Escape" });
    expect(screen.getByRole("dialog", { name: edit.saving })).toBeVisible();
    // the modal dialog hides the fields and the button row from use
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.button.save }),
    ).not.toBeInTheDocument();

    act(() => answer("a2"));

    await waitFor(() =>
      expect(target.onSaved).toHaveBeenCalledWith("a2", { open: true }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  async function startSaveAs(saveAs: SaveAsTarget) {
    editableArchive();
    renderEditing("", { saveAs });
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "new");
    fireEvent.click(within(row()).getByRole("button", { name: edit.saveAs }));
  }

  it("chooses the target, saves and continues with the new archive", async () => {
    const saveAs = saveAsTarget(async () => "a2");
    await startSaveAs(saveAs);

    await waitFor(() =>
      expect(saveAs.onSaved).toHaveBeenCalledWith("a2", { open: true }),
    );
    expect(saveAs.save).toHaveBeenCalledWith("/home/u/b.siard", {
      revision: "r1",
      changes: [{ path: "", field: "description", value: "new" }],
      acceptChangedFile: false,
    });
  });

  it("explains a changed file and continues with acceptChangedFile", async () => {
    const saveAs = saveAsTarget(async (_target, request) => {
      if (!request.acceptChangedFile) {
        throw new ApiError(409, { type: ARCHIVE_CHANGED });
      }
      return "a2";
    });
    await startSaveAs(saveAs);

    const dialog = await screen.findByRole("dialog", {
      name: edit.conflict.title,
    });
    expect(dialog).toHaveTextContent(edit.explanation.text);
    fireEvent.click(
      within(dialog).getByRole("button", { name: edit.explanation.continue }),
    );

    await waitFor(() =>
      expect(saveAs.onSaved).toHaveBeenCalledWith("a2", { open: true }),
    );
    expect(saveAs.choose).toHaveBeenCalledTimes(1);
    expect(saveAs.save).toHaveBeenLastCalledWith(
      "/home/u/b.siard",
      expect.objectContaining({ acceptChangedFile: true }),
    );
  });

  it("sets acceptChangedFile directly from the conflict dialog", async () => {
    const saveAs = saveAsTarget(async () => "a2");
    editableArchive({
      onSave: () => [409, { status: 409, type: ARCHIVE_CHANGED }],
    });
    renderEditing("", { saveAs });
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "new");
    fireEvent.click(
      within(row()).getByRole("button", { name: en.button.save }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: edit.overwrite.confirm }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: edit.conflict.title,
    });

    fireEvent.click(within(dialog).getByRole("button", { name: edit.saveAs }));

    await waitFor(() =>
      expect(saveAs.onSaved).toHaveBeenCalledWith("a2", { open: true }),
    );
    expect(saveAs.save).toHaveBeenCalledTimes(1);
    expect(saveAs.save).toHaveBeenCalledWith(
      "/home/u/b.siard",
      expect.objectContaining({ acceptChangedFile: true }),
    );
  });

  it("does not open the new archive when the host saves to leave, also through the conflict dialog", async () => {
    const saveAs = saveAsTarget(async () => "a2");
    editableArchive({
      onSave: () => [409, { status: 409, type: ARCHIVE_CHANGED }],
    });
    const { controls } = renderEditing("", { saveAs });
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "new");

    let saved: Promise<boolean> | undefined;
    act(() => {
      saved = controls.current?.saveAs?.({ openNewArchive: false });
    });
    await expect(saved).resolves.toBe(true);
    expect(saveAs.onSaved).toHaveBeenLastCalledWith("a2", { open: false });

    change(DB_DESCRIPTION, "again");
    act(() => {
      saved = controls.current?.save({ openNewArchive: false });
    });
    fireEvent.click(
      await screen.findByRole("button", { name: edit.overwrite.confirm }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: edit.conflict.title,
    });
    fireEvent.click(within(dialog).getByRole("button", { name: edit.saveAs }));
    await expect(saved).resolves.toBe(true);
    expect(saveAs.onSaved).toHaveBeenCalledTimes(2);
    expect(saveAs.onSaved).toHaveBeenLastCalledWith("a2", { open: false });
  });

  it("resolves the host's controls once Save and Save as end", async () => {
    const saveAs = saveAsTarget(async () => "a2");
    editableArchive();
    const { controls } = renderEditing("", { saveAs });
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "new");

    let saved: Promise<boolean> | undefined;
    act(() => {
      saved = controls.current?.saveAs?.();
    });
    await expect(saved).resolves.toBe(true);

    change(DB_DESCRIPTION, "again");
    act(() => {
      saved = controls.current?.save();
    });
    fireEvent.click(screen.getByRole("button", { name: en.button.cancel }));
    await expect(saved).resolves.toBe(false);
  });

  it("refuses the host's Save and Save as without a request while a mandatory field is empty", async () => {
    const saveAs = saveAsTarget(async () => "a2");
    const requests = editableArchive();
    const { controls } = renderEditing("", { saveAs });
    await screen.findByRole("textbox", { name: DB_NAME });
    change(DB_NAME, "  ");

    expect(controls.current?.saveDisabledReason).toBe(edit.fillMandatory);
    expect(controls.current?.saveAsDisabledReason).toBe(edit.fillMandatory);
    let saved: Promise<boolean> | undefined;
    act(() => {
      saved = controls.current?.save();
    });
    await expect(saved).resolves.toBe(false);
    act(() => {
      saved = controls.current?.saveAs?.();
    });
    await expect(saved).resolves.toBe(false);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(saveAs.choose).not.toHaveBeenCalled();
    expect(saveAs.save).not.toHaveBeenCalled();
    expect(posts(requests)).toEqual([]);
  });

  it("refuses the host's Save without a request for a file that cannot be written, but not Save as", async () => {
    const saveAs = saveAsTarget(async () => "a2");
    const requests = editableArchive({ metadata: { fileWritable: false } });
    const { controls } = renderEditing("", { saveAs });
    await screen.findByRole("textbox", { name: DB_DESCRIPTION });
    change(DB_DESCRIPTION, "new");

    expect(controls.current?.saveDisabledReason).toBe(edit.notWritable);
    expect(controls.current?.saveAsDisabledReason).toBeNull();
    let saved: Promise<boolean> | undefined;
    act(() => {
      saved = controls.current?.save();
    });
    await expect(saved).resolves.toBe(false);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(posts(requests)).toEqual([]);

    act(() => {
      saved = controls.current?.saveAs?.();
    });
    await expect(saved).resolves.toBe(true);
    expect(saveAs.save).toHaveBeenCalledTimes(1);
  });

  it("keeps the draft when the chooser is cancelled", async () => {
    const saveAs = saveAsTarget(async () => "a2");
    vi.mocked(saveAs.choose).mockResolvedValue(null);
    await startSaveAs(saveAs);

    await waitFor(() => expect(saveAs.choose).toHaveBeenCalled());
    expect(saveAs.save).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: DB_DESCRIPTION })).toHaveValue(
      "new",
    );
  });

  it("names a target that is open in the app", async () => {
    const saveAs = saveAsTarget(async () => {
      throw new ApiError(409, { type: TARGET_OPEN });
    });
    await startSaveAs(saveAs);

    const error = await screen.findByRole("dialog", {
      name: edit.error.title,
    });
    expect(error).toHaveTextContent(
      "b.siard is open in SIARD Suite. Choose another name.",
    );
    fireEvent.click(within(error).getByRole("button", { name: en.button.ok }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("textbox", { name: DB_DESCRIPTION })).toHaveValue(
      "new",
    );
  });

  it("shows the lost-archive view after a 404", async () => {
    const saveAs = saveAsTarget(async () => {
      throw new ApiError(404);
    });
    await startSaveAs(saveAs);

    const error = await screen.findByRole("dialog", {
      name: edit.error.title,
    });
    fireEvent.click(within(error).getByRole("button", { name: en.button.ok }));

    expect(await screen.findByText(edit.lost.notOpen)).toBeInTheDocument();
  });
});
