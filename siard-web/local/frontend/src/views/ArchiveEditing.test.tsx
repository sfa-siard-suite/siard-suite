import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { focusManager } from "@tanstack/react-query";
import { beforeEach, expect, test } from "vitest";
import type { createMemoryRouter } from "react-router";
import { i18n } from "@siard-web/shared";
import en from "@siard-web/shared/i18n/en.json";
import { renderAt } from "../test/render";
import {
  type Answer,
  HOME,
  type RecordedRequest,
  type Routes,
  stubRoutes,
} from "../test/routes";

/**
 * Spec local-web-archive-inspection, requirements "Save as tells when the file changed meanwhile", "Leaving an
 * archive with unsaved changes" and "The browser warns before a tab with unsaved changes is closed", and the
 * Save as wiring of "Save as writes a new archive file" (design D1, D6, D12, D13 of edit-archive-metadata), and of change
 * edit-metadata-page-navigation: "Leaving the archive page closes the archive" and "The leave dialog checks Save and
 * Save as like the action bar", with the browser's back (design D2-D5).
 */

type Router = ReturnType<typeof createMemoryRouter>;

const edit = en.archive.edit;
const leave = en.inspect.leave;
const DESCRIPTION = en.archive.metadata.description;
const ARCHIVE_CHANGED = "urn:siard-suite:archive-changed";
const TARGET = `${HOME}/b.siard`;

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

function archive(description: string) {
  return {
    dbName: "Sample Database",
    description,
    dataOwner: "owner",
    dataOriginTimespan: "2020",
    schemas: [{ index: 0, name: "SampleSchema" }],
    formatEditable: true,
    fileWritable: true,
    revision: "r1",
    fileName: "a.siard",
    version: "2.2",
  };
}

/**
 * Archive a1 with the description "old", and a2, the copy Save as makes, with "new". Saves and save-as requests
 * are answered in turn by `saves` and `saveAs`; the chooser shows the home folder, where b.siard does not exist.
 */
/** Schema 0 of a1, for moving within the archive. */
const schema = {
  index: 0,
  name: "SampleSchema",
  description: null,
  tables: [],
  views: [],
  types: [],
  routines: [],
};

function stubArchive({
  saves = [[200, { revision: "r2" }]],
  saveAs = [[201, { archiveId: "a2" }]],
  fileWritable = true,
  more = {},
}: {
  saves?: Answer[];
  saveAs?: Answer[];
  fileWritable?: boolean;
  /** Further routes, which replace those above. */
  more?: Routes;
} = {}) {
  const inTurn = (answers: Answer[]) => () =>
    answers.shift() ?? [500, { status: 500 }];
  const routes: Routes = {
    "GET /api/archives/a1": [200, { ...archive("old"), fileWritable }],
    "GET /api/archives/a1/schemas/0": [200, schema],
    "GET /api/archives/a2": [200, archive("new")],
    "POST /api/archives/a1/metadata": inTurn(saves),
    "POST /api/archive-files/a1/save-as": inTurn(saveAs),
    "DELETE /api/archives/a1": [204],
    "DELETE /api/archives/a2": [204],
    "GET /api/files/places": [200, [{ kind: "home", path: HOME }]],
    "GET /api/files": [
      200,
      { path: HOME, parent: "/home/me", truncated: false, entries: [] },
    ],
    "GET /api/files/entry": ({ url }) =>
      url.searchParams.get("path") === HOME
        ? [
            200,
            {
              name: "My Data",
              path: HOME,
              parent: "/home/me",
              folder: true,
              writable: true,
            },
          ]
        : [404, { status: 404 }],
    ...more,
  };
  return stubRoutes(routes);
}

/**
 * Table 0 of schema 0 in a1 and in a2, with rows r0 to r2 and two columns, where every search finds row 1 in both
 * columns.
 */
function tableRoutes(): Routes {
  const routes: Routes = {};
  for (const id of ["a1", "a2"]) {
    const table = `/api/archives/${id}/schemas/0/tables/0`;
    routes[`GET /api/archives/${id}/schemas/0`] = [
      200,
      {
        ...schema,
        tables: [{ index: 0, name: "payment", rows: 3, columnCount: 2 }],
      },
    ];
    routes[`GET ${table}`] = [
      200,
      {
        index: 0,
        name: "payment",
        description: null,
        rows: 3,
        columns: [
          { position: 1, name: "id", type: "INTEGER" },
          { position: 2, name: "name", type: "VARCHAR(20)" },
        ],
      },
    ];
    routes[`GET ${table}/rows`] = [
      200,
      {
        total: 3,
        offset: 0,
        rows: [0, 1, 2].map((row) => ({
          row,
          cells: [0, 1].map(() => ({
            type: "text",
            value: `r${row}`,
            truncated: false,
          })),
        })),
      },
    ];
    routes[`GET ${table}/search`] = [
      200,
      { found: true, row: 1, columns: [0, 1], complete: false },
    ];
  }
  return routes;
}

/** Opens archive a1, coming from the start page, and changes its description; returns the router. */
async function changeDescription() {
  const { router } = renderAt("/archives/a1", { before: ["/"] });
  const input = await screen.findByRole("textbox", { name: DESCRIPTION });
  fireEvent.change(input, { target: { value: "mine" } });
  return router;
}

/** The browser's back button. */
function goBack(router: Router) {
  act(() => {
    void router.navigate(-1);
  });
}

const row = () => screen.getByRole("group");

/** Chooses b.siard in the chooser's save mode, typed without its extension. */
async function chooseTarget() {
  const chooser = await screen.findByRole("dialog", {
    name: en.fileChooser.titleSave,
  });
  await within(chooser).findByRole("list", { name: HOME });
  fireEvent.change(
    within(chooser).getByRole("textbox", { name: en.fileChooser.name }),
    { target: { value: "b" } },
  );
  fireEvent.click(
    within(chooser).getByRole("button", { name: en.fileChooser.save }),
  );
}

/** The explanation dialog, once the chooser closed. */
async function findExplanation() {
  await screen.findByText(edit.explanation.text);
  return screen.getByRole("dialog");
}

const saveAsBodies = (requests: RecordedRequest[]) =>
  requests
    .filter((request) => request.url.pathname.endsWith("/save-as"))
    .map((request) => JSON.parse(request.body) as unknown);

const deleted = (requests: RecordedRequest[]) =>
  requests
    .filter((request) => request.method === "DELETE")
    .map((request) => request.url.pathname);

/** Whether the page cancels a `beforeunload` event, so the browser asks before leaving. */
function unloadCancelled() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

async function expectStartPage() {
  expect(
    await screen.findByRole("region", { name: "SIARD" }),
  ).toBeInTheDocument();
}

async function expectArchivePage(value: string) {
  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: DESCRIPTION })).toHaveValue(
      value,
    ),
  );
  expect(screen.queryByRole("region", { name: "SIARD" })).toBeNull();
}

test("the bottom row has Close on the left and the draft's actions while there are changes", async () => {
  stubArchive();
  renderAt("/archives/a1");
  await screen.findByRole("textbox", { name: DESCRIPTION });
  expect(
    within(row())
      .getAllByRole("button")
      .map((button) => button.textContent),
  ).toEqual([en.inspect.close, en.export.button]);

  fireEvent.change(screen.getByRole("textbox", { name: DESCRIPTION }), {
    target: { value: "mine" },
  });

  expect(row()).toHaveTextContent("Changed fields: 1");
  expect(
    within(row())
      .getAllByRole("button")
      .map((button) => button.textContent),
  ).toEqual([
    en.inspect.close,
    en.export.button,
    edit.discard,
    edit.saveAs,
    edit.save,
  ]);
});

test("Save as chooses a .siard file in save mode and shows the new archive", async () => {
  const requests = stubArchive();
  await changeDescription();

  fireEvent.click(within(row()).getByRole("button", { name: edit.saveAs }));
  await chooseTarget();

  // the new archive, without changes and without any explanation dialog
  await expectArchivePage("new");
  expect(screen.queryByRole("img", { name: edit.changed })).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(saveAsBodies(requests)).toEqual([
    {
      path: TARGET,
      revision: "r1",
      changes: [{ path: "", field: "description", value: "mine" }],
      acceptChangedFile: false,
    },
  ]);
  // Close now closes the new archive
  fireEvent.click(
    within(row()).getByRole("button", { name: en.inspect.close }),
  );
  await expectStartPage();
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a2"]));
});

test("Save as of a changed file explains, and Continue sends it again accepting the change", async () => {
  const requests = stubArchive({
    saveAs: [
      [409, { status: 409, type: ARCHIVE_CHANGED }],
      [201, { archiveId: "a2" }],
    ],
  });
  await changeDescription();

  fireEvent.click(within(row()).getByRole("button", { name: edit.saveAs }));
  await chooseTarget();
  const explanation = await findExplanation();
  fireEvent.click(
    within(explanation).getByRole("button", {
      name: edit.explanation.continue,
    }),
  );

  await expectArchivePage("new");
  expect(
    saveAsBodies(requests).map(
      (body) => (body as { acceptChangedFile: boolean }).acceptChangedFile,
    ),
  ).toEqual([false, true]);
});

test("Save as from the conflict dialog accepts the changed file at once", async () => {
  const requests = stubArchive({
    saves: [[409, { status: 409, type: ARCHIVE_CHANGED }]],
  });
  await changeDescription();
  fireEvent.click(within(row()).getByRole("button", { name: edit.save }));
  fireEvent.click(screen.getByRole("button", { name: edit.overwrite.confirm }));
  const conflict = await screen.findByRole("dialog", {
    name: edit.conflict.title,
  });

  fireEvent.click(within(conflict).getByRole("button", { name: edit.saveAs }));
  await chooseTarget();

  await expectArchivePage("new");
  expect(saveAsBodies(requests)).toHaveLength(1);
  expect(saveAsBodies(requests)[0]).toMatchObject({ acceptChangedFile: true });
});

test("cancelling the explanation writes nothing and keeps the draft", async () => {
  const requests = stubArchive({
    saveAs: [[409, { status: 409, type: ARCHIVE_CHANGED }]],
  });
  await changeDescription();

  fireEvent.click(within(row()).getByRole("button", { name: edit.saveAs }));
  await chooseTarget();
  const explanation = await findExplanation();
  fireEvent.click(
    within(explanation).getByRole("button", { name: edit.cancel }),
  );

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await expectArchivePage("mine");
  expect(saveAsBodies(requests)).toHaveLength(1);
  expect(row()).toHaveTextContent("Changed fields: 1");
});

test("Save as without a session shows the session warning, not the explanation", async () => {
  stubArchive({ saveAs: [[401, { status: 401 }]] });
  await changeDescription();

  fireEvent.click(within(row()).getByRole("button", { name: edit.saveAs }));
  await chooseTarget();

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("Close with changes asks, and Discard closes the archive and goes home", async () => {
  const requests = stubArchive();
  await changeDescription();

  fireEvent.click(
    within(row()).getByRole("button", { name: en.inspect.close }),
  );
  const dialog = screen.getByRole("dialog", { name: leave.title });
  expect(
    within(dialog)
      .getAllByRole("button")
      .map((button) => button.textContent),
  ).toEqual([leave.stay, edit.discard, edit.saveAs, edit.save]);
  expect(deleted(requests)).toEqual([]);

  fireEvent.click(within(dialog).getByRole("button", { name: edit.discard }));

  await expectStartPage();
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a1"]));
  expect(requests.filter((request) => request.method === "POST")).toEqual([]);
});

test.each([
  ["home link", "SIARD Suite"],
  ["app menu's Info", en.menu.item.info],
  ["app menu's log file entry", en.menu.item.showLogFile],
])("the app bar's %s asks, and Stay keeps the page", async (_, name) => {
  const requests = stubArchive();
  await changeDescription();

  if (name === "SIARD Suite") {
    fireEvent.click(screen.getByRole("link", { name }));
  } else {
    fireEvent.click(screen.getByRole("button", { name: en.menu.title }));
    fireEvent.click(screen.getByRole("menuitem", { name }));
  }
  const dialog = screen.getByRole("dialog", { name: leave.title });
  fireEvent.click(within(dialog).getByRole("button", { name: leave.stay }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await expectArchivePage("mine");
  expect(deleted(requests)).toEqual([]);
});

test("the app bar's link leaves after Discard and closes the archive", async () => {
  const requests = stubArchive();
  await changeDescription();

  fireEvent.click(screen.getByRole("link", { name: "SIARD Suite" }));
  fireEvent.click(screen.getByRole("button", { name: edit.discard }));

  await expectStartPage();
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a1"]));
});

test("Save in the leave dialog saves after Overwrite, then closes", async () => {
  const requests = stubArchive();
  await changeDescription();

  fireEvent.click(
    within(row()).getByRole("button", { name: en.inspect.close }),
  );
  fireEvent.click(screen.getByRole("button", { name: edit.save }));
  fireEvent.click(
    await screen.findByRole("button", { name: edit.overwrite.confirm }),
  );

  await expectStartPage();
  expect(
    requests
      .filter((request) => request.method === "POST")
      .map((request) => request.url.pathname),
  ).toEqual(["/api/archives/a1/metadata"]);
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a1"]));
});

test("Save as in the leave dialog closes the new archive", async () => {
  const requests = stubArchive();
  await changeDescription();

  fireEvent.click(
    within(row()).getByRole("button", { name: en.inspect.close }),
  );
  fireEvent.click(screen.getByRole("button", { name: edit.saveAs }));
  await chooseTarget();

  await expectStartPage();
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a2"]));
});

test("a save from the leave dialog answered 409 stays on the page", async () => {
  const requests = stubArchive({
    saves: [[409, { status: 409, type: ARCHIVE_CHANGED }]],
  });
  await changeDescription();

  fireEvent.click(
    within(row()).getByRole("button", { name: en.inspect.close }),
  );
  fireEvent.click(screen.getByRole("button", { name: edit.save }));
  fireEvent.click(
    await screen.findByRole("button", { name: edit.overwrite.confirm }),
  );
  const conflict = await screen.findByRole("dialog", {
    name: edit.conflict.title,
  });
  fireEvent.click(within(conflict).getByRole("button", { name: edit.cancel }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await expectArchivePage("mine");
  expect(deleted(requests)).toEqual([]);
});

test("a save from the leave dialog answered 401 shows the session warning and stays", async () => {
  const requests = stubArchive({ saves: [[401, { status: 401 }]] });
  await changeDescription();

  fireEvent.click(
    within(row()).getByRole("button", { name: en.inspect.close }),
  );
  fireEvent.click(screen.getByRole("button", { name: edit.save }));
  fireEvent.click(
    await screen.findByRole("button", { name: edit.overwrite.confirm }),
  );

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "SIARD" })).toBeNull();
  expect(deleted(requests)).toEqual([]);
  expect(unloadCancelled()).toBe(false);
});

test("Close leaves the lost-archive view without the leave dialog", async () => {
  const requests = stubArchive({
    saves: [
      [
        500,
        {
          status: 500,
          type: "urn:siard-suite:archive-not-reopened",
          cause: "disk-full",
        },
      ],
    ],
  });
  await changeDescription();
  fireEvent.click(within(row()).getByRole("button", { name: edit.save }));
  fireEvent.click(screen.getByRole("button", { name: edit.overwrite.confirm }));
  fireEvent.click(
    within(
      await screen.findByRole("dialog", { name: edit.error.title }),
    ).getByRole("button", { name: edit.ok }),
  );
  expect(await screen.findByText(edit.lost.damaged)).toBeInTheDocument();
  expect(unloadCancelled()).toBe(false);
  // coming back to the window, e.g. after copying a text, requests nothing and keeps the list
  const count = requests.length;
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(requests).toHaveLength(count);
  expect(screen.getByText(edit.lost.damaged)).toBeInTheDocument();

  fireEvent.click(
    within(row()).getByRole("button", { name: en.inspect.close }),
  );

  await expectStartPage();
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a1"]));
});

test("a lost archive's list needs no session, and Close leaves on a 401", async () => {
  let session = true;
  const requests = stubRoutes({
    "GET /api/archives/a1": () =>
      session ? [200, archive("old")] : [401, { status: 401 }],
    // the save damages the file, and the session ends meanwhile
    "POST /api/archives/a1/metadata": () => {
      session = false;
      return [
        500,
        {
          status: 500,
          type: "urn:siard-suite:archive-not-reopened",
          cause: "disk-full",
        },
      ];
    },
    "DELETE /api/archives/a1": [401, { status: 401 }],
  });
  await changeDescription();
  fireEvent.click(within(row()).getByRole("button", { name: edit.save }));
  fireEvent.click(screen.getByRole("button", { name: edit.overwrite.confirm }));
  fireEvent.click(
    within(
      await screen.findByRole("dialog", { name: edit.error.title }),
    ).getByRole("button", { name: edit.ok }),
  );
  await screen.findByText(edit.lost.damaged);
  const count = requests.length;

  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await new Promise((resolve) => setTimeout(resolve, 100));

  expect(requests).toHaveLength(count);
  expect(screen.getByLabelText(edit.lost.changes)).toHaveTextContent("mine");
  expect(screen.queryByText(en.session.missing)).toBeNull();

  fireEvent.click(
    within(row()).getByRole("button", { name: en.inspect.close }),
  );

  await expectStartPage();
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a1"]));
  for (const request of requests) {
    expect(request.url.search).not.toContain("token");
  }
});

test("an archive closed in another tab shows the unsaved changes as a list, and Close leaves without asking", async () => {
  let open = true;
  const requests = stubRoutes({
    "GET /api/archives/a1": () =>
      open ? [200, archive("old")] : [404, { status: 404 }],
    "DELETE /api/archives/a1": [404, { status: 404 }],
  });
  await changeDescription();
  // tab A closed the archive; this tab gets the focus again
  open = false;
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

  expect(await screen.findByText(edit.lost.notOpen)).toBeInTheDocument();
  expect(screen.getByLabelText(edit.lost.changes)).toHaveTextContent("mine");
  expect(unloadCancelled()).toBe(false);

  fireEvent.click(
    within(row()).getByRole("button", { name: en.inspect.close }),
  );

  await expectStartPage();
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a1"]));
});

// --- edit-metadata-page-navigation: back and forward, leaving closes the archive, the dialog's checks

test("back asks; Stay keeps the page and the text, Discard goes back and closes the archive", async () => {
  const requests = stubArchive();
  const router = await changeDescription();

  goBack(router);
  const dialog = await screen.findByRole("dialog", { name: leave.title });
  fireEvent.click(within(dialog).getByRole("button", { name: leave.stay }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(router.state.location.pathname).toBe("/archives/a1");
  await expectArchivePage("mine");

  goBack(router);
  fireEvent.click(
    within(await screen.findByRole("dialog", { name: leave.title })).getByRole(
      "button",
      { name: edit.discard },
    ),
  );
  await expectStartPage();
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a1"]));
  expect(requests.filter((request) => request.method === "POST")).toEqual([]);
});

test("moving within the archive and back does not ask and keeps the draft", async () => {
  const requests = stubArchive();
  const router = await changeDescription();

  await act(async () => {
    await router.navigate("/archives/a1/schemas");
  });
  goBack(router);

  await expectArchivePage("mine");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(router.state.location.pathname).toBe("/archives/a1");
  expect(deleted(requests)).toEqual([]);
});

test("back still asks after the data was reloaded on focus", async () => {
  stubArchive();
  const router = await changeDescription();
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await new Promise((resolve) => setTimeout(resolve, 100));

  goBack(router);

  expect(
    await screen.findByRole("dialog", { name: leave.title }),
  ).toBeInTheDocument();
  // the open dialog hides the page from assistive technology
  expect(
    screen.getByRole("textbox", { name: DESCRIPTION, hidden: true }),
  ).toHaveValue("mine");
});

test("with an empty mandatory field the dialog's Save and Save as are disabled and send nothing", async () => {
  const requests = stubArchive();
  await changeDescription();
  fireEvent.change(
    screen.getByRole("textbox", {
      // a mandatory field's label ends with " *"
      name: `${en.archive.metadata.dbName} *`,
    }),
    {
      target: { value: "" },
    },
  );

  fireEvent.click(
    within(row()).getByRole("button", { name: en.inspect.close }),
  );
  const dialog = screen.getByRole("dialog", { name: leave.title });
  for (const name of [edit.saveAs, edit.save]) {
    const button = within(dialog).getByRole("button", { name });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription(edit.fillMandatory);
    fireEvent.click(button);
  }
  expect(
    screen.queryByRole("dialog", { name: en.fileChooser.titleSave }),
  ).toBeNull();
  expect(requests.filter((request) => request.method === "POST")).toEqual([]);

  fireEvent.click(within(dialog).getByRole("button", { name: edit.discard }));
  await expectStartPage();
});

test("for a file the agent may not write, the dialog's Save is disabled and Save as works", async () => {
  const requests = stubArchive({ fileWritable: false });
  const router = await changeDescription();

  goBack(router);
  const dialog = await screen.findByRole("dialog", { name: leave.title });
  const save = within(dialog).getByRole("button", { name: edit.save });
  expect(save).toHaveAttribute("aria-disabled", "true");
  expect(save).toHaveAccessibleDescription(edit.notWritable);
  fireEvent.click(save);
  expect(requests.filter((request) => request.method === "POST")).toEqual([]);
  const saveAs = within(dialog).getByRole("button", { name: edit.saveAs });
  expect(saveAs).not.toHaveAttribute("aria-disabled");
  fireEvent.click(saveAs);
  await chooseTarget();

  await expectStartPage();
  expect(saveAsBodies(requests)).toHaveLength(1);
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a2"]));
});

test("leaving without changes closes the archive once; forward then shows that it is no longer open", async () => {
  let open = true;
  const requests = stubRoutes({
    "GET /api/archives/a1": () =>
      open ? [200, archive("old")] : [404, { status: 404 }],
    "DELETE /api/archives/a1": () => {
      open = false;
      return [204];
    },
  });
  const { router } = renderAt("/archives/a1", { before: ["/"] });
  await screen.findByRole("textbox", { name: DESCRIPTION });

  goBack(router);

  await expectStartPage();
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a1"]));

  act(() => {
    void router.navigate(1);
  });
  expect(await screen.findByText(en.archive.notOpen)).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: en.inspect.backToStart }),
  ).toBeInTheDocument();
});

test("moving in the tree and Save as from the action bar close nothing", async () => {
  const requests = stubArchive();
  const { router } = renderAt("/archives/a1");
  await screen.findByRole("textbox", { name: DESCRIPTION });
  await act(async () => {
    await router.navigate("/archives/a1/schemas");
  });
  await act(async () => {
    await router.navigate("/archives/a1");
  });
  fireEvent.change(await screen.findByRole("textbox", { name: DESCRIPTION }), {
    target: { value: "mine" },
  });

  fireEvent.click(within(row()).getByRole("button", { name: edit.saveAs }));
  await chooseTarget();

  await expectArchivePage("new");
  expect(router.state.location.pathname).toBe("/archives/a2");
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(deleted(requests)).toEqual([]);
});

// spec archive-browsing "Another archive starts without the previous archive's errors" (design D10): the
// browser stays mounted when the page moves to another archive, as after Save as
test("moving to another archive drops the load error of the previous one", async () => {
  const requests = stubRoutes({
    "GET /api/archives/a1": [200, archive("old")],
    "GET /api/archives/a1/schemas/0": [500, { status: 500 }],
    "GET /api/archives/a2": [200, archive("new")],
    "DELETE /api/archives/a1": [204],
  });
  const { router } = renderAt("/archives/a1/schemas/0");
  expect(
    await screen.findByText(en.archive.contentLoadError),
  ).toBeInTheDocument();

  act(() => {
    void router.navigate("/archives/a2");
  });

  expect(await screen.findByRole("textbox", { name: DESCRIPTION })).toHaveValue(
    "new",
  );
  expect(screen.queryByText(en.archive.contentLoadError)).toBeNull();
  // the address moved to another archive without unmounting the page: the previous one is closed (design D4)
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a1"]));
});

// the same requirement, scenarios "The new archive is not open" and "The new archive without a session"
test.each([
  [404, en.archive.notOpen],
  [401, en.session.missing],
])(
  "moving to another archive answered %i shows its own message, not the previous load error",
  async (status, message) => {
    stubRoutes({
      "GET /api/archives/a1": [200, archive("old")],
      "GET /api/archives/a1/schemas/0": [500, { status: 500 }],
      "GET /api/archives/a2": [status, { status }],
      "DELETE /api/archives/a1": [204],
    });
    const { router } = renderAt("/archives/a1/schemas/0");
    expect(
      await screen.findByText(en.archive.contentLoadError),
    ).toBeInTheDocument();

    act(() => {
      void router.navigate("/archives/a2");
    });

    expect(
      await screen.findByText(message, { exact: false }),
    ).toBeInTheDocument();
    expect(screen.queryByText(en.archive.contentLoadError)).toBeNull();
    expect(screen.queryByText("Sample Database")).toBeNull();
  },
);

test("leaving goes ahead when closing is answered 404", async () => {
  const requests = stubRoutes({
    "GET /api/archives/a1": [200, archive("old")],
    "DELETE /api/archives/a1": [404, { status: 404 }],
  });
  renderAt("/archives/a1");
  await screen.findByRole("textbox", { name: DESCRIPTION });

  fireEvent.click(screen.getByRole("link", { name: "SIARD Suite" }));

  await expectStartPage();
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a1"]));
});

test("without a session, back shows no dialog, leaves, and no token appears", async () => {
  let session = true;
  const requests = stubRoutes({
    "GET /api/archives/a1": () =>
      session ? [200, archive("old")] : [401, { status: 401 }],
    "DELETE /api/archives/a1": [401, { status: 401 }],
  });
  const router = await changeDescription();
  session = false;
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();

  goBack(router);

  await expectStartPage();
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(deleted(requests)).toEqual(["/api/archives/a1"]));
  expect(router.state.location.search).not.toContain("token");
  for (const request of requests) {
    expect(request.url.search).not.toContain("token");
  }
});

test("StrictMode's second mount closes nothing", async () => {
  const requests = stubArchive();
  renderAt("/archives/a1", { strict: true });
  await screen.findByRole("textbox", { name: DESCRIPTION });
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(deleted(requests)).toEqual([]);
});

test("the tab warns before closing only while there are changes", async () => {
  stubArchive();
  renderAt("/archives/a1");
  await screen.findByRole("textbox", { name: DESCRIPTION });
  expect(unloadCancelled()).toBe(false);

  fireEvent.change(screen.getByRole("textbox", { name: DESCRIPTION }), {
    target: { value: "mine" },
  });
  expect(unloadCancelled()).toBe(true);

  fireEvent.click(within(row()).getByRole("button", { name: edit.discard }));
  await waitFor(() => expect(unloadCancelled()).toBe(false));
});

test("after a 401 the tab does not warn and the draft is no longer shown", async () => {
  let session = true;
  const requests = stubRoutes({
    "GET /api/archives/a1": () =>
      session ? [200, archive("old")] : [401, { status: 401 }],
    "GET /api/archives/a1/schemas/0": [401, { status: 401 }],
  });
  await changeDescription();
  fireEvent.change(
    screen.getByRole("textbox", { name: en.archive.metadata.archiver }),
    { target: { value: "someone" } },
  );
  expect(row()).toHaveTextContent("Changed fields: 2");
  expect(unloadCancelled()).toBe(true);
  session = false;

  // the next request of the archive, here a page of the tree, is answered 401
  fireEvent.click(
    screen.getByRole("button", { name: "Show or hide Schemas (1)" }),
  );
  fireEvent.click(await screen.findByRole("link", { name: "SampleSchema" }));

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(unloadCancelled()).toBe(false);
  // spec archive-metadata-editing, "Draft after the session is lost", "Editing needs a session" and
  // "Bar without a session": no input, no action bar, no metadata value and no save request
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("group")).toBeNull();
  expect(screen.queryByText("Sample Database")).toBeNull();
  expect(requests.filter((request) => request.method === "POST")).toEqual([]);
  expect(screen.queryByDisplayValue("mine")).toBeNull();
  for (const request of requests) {
    expect(request.url.search).not.toContain("token");
  }
});

// spec archive-browsing "Where the table search starts and when it starts over", scenario "Changes that start
// over": Save as opens the copy, whose browser starts without the original's search (improve-table-search D6)
test("the table search starts over in the copy Save as opens", async () => {
  stubArchive({ more: tableRoutes() });
  const { router } = renderAt("/archives/a1");
  fireEvent.change(await screen.findByRole("textbox", { name: DESCRIPTION }), {
    target: { value: "mine" },
  });
  await act(async () => {
    await router.navigate("/archives/a1/schemas/0/tables/0/records");
  });
  await screen.findAllByText("r2");
  const field = () => screen.getByLabelText(en.search.table.dialog.search);
  const next = () => screen.getByRole("button", { name: en.button.next });
  const previous = () =>
    screen.getByRole("button", { name: en.button.previous });
  const marked = () => document.querySelectorAll(".search-match");

  fireEvent.change(field(), { target: { value: "r1" } });
  fireEvent.click(next());
  await waitFor(() => expect(marked()).toHaveLength(1));
  fireEvent.click(next());
  await waitFor(() => expect(previous()).not.toHaveAttribute("aria-disabled"));

  fireEvent.click(within(row()).getByRole("button", { name: edit.saveAs }));
  await chooseTarget();
  await expectArchivePage("new");
  await act(async () => {
    await router.navigate("/archives/a2/schemas/0/tables/0/records");
  });
  await screen.findAllByText("r2");

  expect(marked()).toHaveLength(0);
  expect(field()).toHaveValue("");
  expect(previous()).toHaveAttribute("aria-disabled", "true");
  expect(screen.queryByTestId("search-status")).toBeNull();
});
