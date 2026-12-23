import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { focusManager } from "@tanstack/react-query";
import { beforeEach, expect, test, vi } from "vitest";
import { i18n } from "@siard-web/shared";
import de from "@siard-web/shared/i18n/de.json";
import en from "@siard-web/shared/i18n/en.json";
import fr from "@siard-web/shared/i18n/fr.json";
import it from "@siard-web/shared/i18n/it.json";
import { renderAt } from "../test/render";
import {
  type Answer,
  HOME,
  type RecordedRequest,
  type Routes,
  stubRoutes,
} from "../test/routes";
import { FakeEventSource } from "../test/setup";

// Spec requirements "Export button on the archive page", "Export dialog choices", "Starting an export" (dialog part)
// and "Progress dialog and result" of local-web-table-export

const ex = en.export;
const EXPORTS = "/api/archive-files/a1/exports";
const DESCRIPTION = en.archive.metadata.description;

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

/** Archive a1 with SampleSchema (TSIMPLE, TCOMPLEX) and OtherSchema (TSIMPLE); `start` answers the export request. */
function stub(start: Answer = [202, { exportId: "e1" }], more: Routes = {}) {
  return stubRoutes({
    "GET /api/archives/a1": [
      200,
      {
        dbName: "Sample Database",
        description: "old",
        schemas: [
          { index: 0, name: "SampleSchema" },
          { index: 1, name: "OtherSchema" },
        ],
        formatEditable: true,
        fileWritable: true,
        revision: "r1",
        fileName: "a.siard",
        version: "2.2",
      },
    ],
    "GET /api/archives/a1/schemas/0": [
      200,
      schemaWith(0, "SampleSchema", ["TSIMPLE", "TCOMPLEX"]),
    ],
    "GET /api/archives/a1/schemas/1": [
      200,
      schemaWith(1, "OtherSchema", ["TSIMPLE"]),
    ],
    "DELETE /api/archives/a1": [204],
    "GET /api/files/places": [200, [{ kind: "home", path: HOME }]],
    "GET /api/files": [
      200,
      { path: HOME, parent: "/home/me", truncated: false, entries: [] },
    ],
    "GET /api/system/info": [200, { appVersion: "2.2", javaVersion: "21" }],
    [`POST ${EXPORTS}`]: start,
    [`DELETE ${EXPORTS}/e1`]: [204],
    "POST /api/files/reveal": [204],
    ...more,
  });
}

function schemaWith(index: number, name: string, tables: string[]) {
  return {
    index,
    name,
    description: null,
    tables: tables.map((table, i) => ({
      index: i,
      name: table,
      rows: 4,
      columnCount: 2,
    })),
    views: [],
    types: [],
    routines: [],
  };
}

async function openDialog() {
  const { router } = renderAt("/archives/a1", { before: ["/"] });
  fireEvent.click(await screen.findByRole("button", { name: ex.button }));
  return {
    router,
    dialog: await screen.findByRole("dialog", { name: ex.title }),
  };
}

/** Checks the table `name` of the schema at `schema` (0: SampleSchema) in the dialog. */
async function check(dialog: HTMLElement, name: string, nth = 0) {
  const boxes = await within(dialog).findAllByRole("checkbox", { name });
  fireEvent.click(boxes[nth]!);
}

async function chooseHome(dialog: HTMLElement) {
  fireEvent.click(
    within(dialog).getByRole("button", { name: ex.chooseFolder }),
  );
  const chooser = await screen.findByRole("dialog", {
    name: en.fileChooser.titleFolder,
  });
  await within(chooser).findByRole("list", { name: HOME });
  fireEvent.click(
    within(chooser).getByRole("button", { name: en.fileChooser.chooseFolder }),
  );
  await within(dialog).findByText(HOME);
}

const start = (dialog: HTMLElement) =>
  within(dialog).getByRole("button", { name: ex.start });

const posts = (requests: RecordedRequest[]) =>
  requests.filter(
    (request) => request.method === "POST" && request.url.pathname === EXPORTS,
  );

function stream() {
  const source = FakeEventSource.find(`${EXPORTS}/e1/events`);
  expect(source).toBeDefined();
  return source!;
}

function send(state: unknown) {
  act(() => stream().emit("state", state));
}

async function startTsimple() {
  const opened = await openDialog();
  await check(opened.dialog, "TSIMPLE");
  await chooseHome(opened.dialog);
  fireEvent.click(start(opened.dialog));
  await waitFor(() => stream());
  return opened;
}

function noToken(
  requests: RecordedRequest[],
  router: { state: { location: { search: string } } },
) {
  expect(router.state.location.search).not.toContain("token");
  for (const request of requests) {
    expect(request.url.search).not.toContain("token");
  }
}

test("open the dialog: all tables unchecked, no export request", async () => {
  const requests = stub();
  const { dialog } = await openDialog();

  await within(dialog).findAllByRole("checkbox", { name: "TSIMPLE" });
  const boxes = within(dialog).getAllByRole("checkbox");
  expect(boxes.map((box) => box.closest("label")?.textContent)).toEqual([
    "SampleSchema",
    "TSIMPLE",
    "TCOMPLEX",
    "OtherSchema",
    "TSIMPLE",
  ]);
  boxes.forEach((box) => expect(box).not.toBeChecked());
  expect(within(dialog).getByText(ex.noFolder)).toBeInTheDocument();
  expect(posts(requests)).toEqual([]);
});

test("unsaved changes disable Export with a tooltip", async () => {
  stub();
  renderAt("/archives/a1");
  fireEvent.change(await screen.findByRole("textbox", { name: DESCRIPTION }), {
    target: { value: "mine" },
  });

  const button = screen.getByRole("button", { name: ex.button });
  expect(button).toHaveAttribute("aria-disabled", "true");
  fireEvent.mouseOver(button);
  expect(await screen.findByRole("tooltip")).toHaveTextContent(
    ex.unsavedChanges,
  );
  fireEvent.mouseLeave(button);
  await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  act(() => button.focus());
  fireEvent.focus(button);
  expect(await screen.findByRole("tooltip")).toHaveTextContent(
    ex.unsavedChanges,
  );
  fireEvent.click(button);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("without a session the archive page offers no Export", async () => {
  const requests = stubRoutes({
    "GET /api/archives/a1": [401, { status: 401 }],
  });
  const { router } = renderAt("/archives/a1");

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: ex.button })).toBeNull();
  noToken(requests, router);
});

test("choose tables and folder: a schema checks its tables, Start sends them", async () => {
  const requests = stub();
  const { dialog } = await openDialog();

  await check(dialog, "TSIMPLE");
  const sample = within(dialog).getByRole("checkbox", { name: "SampleSchema" });
  expect(sample).toHaveAttribute("data-indeterminate", "true");
  expect(start(dialog)).toBeDisabled();

  await chooseHome(dialog);
  expect(start(dialog)).toBeEnabled();

  fireEvent.click(
    within(dialog).getByRole("checkbox", { name: "OtherSchema" }),
  );
  fireEvent.click(start(dialog));

  await waitFor(() => expect(posts(requests)).toHaveLength(1));
  expect(JSON.parse(posts(requests)[0]!.body)).toEqual({
    format: "html",
    folder: HOME,
    tables: [
      { schema: "SampleSchema", table: "TSIMPLE" },
      { schema: "OtherSchema", table: "TSIMPLE" },
    ],
  });
});

test("nothing chosen: Start disabled, Cancel closes without a request", async () => {
  const requests = stub();
  const { dialog } = await openDialog();
  await check(dialog, "TSIMPLE");
  expect(start(dialog)).toBeDisabled();

  fireEvent.click(
    within(dialog).getByRole("button", { name: en.button.cancel }),
  );

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(posts(requests)).toEqual([]);
});

test("another tab closed the archive: 404, message, OK returns to the start page", async () => {
  stub([404, { status: 404 }]);
  const { dialog, router } = await openDialog();
  await check(dialog, "TSIMPLE");
  await chooseHome(dialog);

  fireEvent.click(start(dialog));

  expect(
    await within(dialog).findByText(en.archive.notOpen),
  ).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: en.button.ok }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
});

test("window regains focus: the dialog keeps its tables and folder", async () => {
  stub();
  const { dialog } = await openDialog();
  await check(dialog, "TCOMPLEX");
  await chooseHome(dialog);

  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

  expect(screen.getByRole("dialog", { name: ex.title })).toBe(dialog);
  expect(
    within(dialog).getByRole("checkbox", { name: "TCOMPLEX" }),
  ).toBeChecked();
  expect(within(dialog).getByText(HOME)).toBeInTheDocument();
  expect(start(dialog)).toBeEnabled();
  act(() => focusManager.setFocused(undefined));
});

test("window regains focus while exporting: the page does not reload until the export ends", async () => {
  const requests = stub();
  await startTsimple();
  const archiveLoads = () =>
    requests.filter(
      (request) =>
        request.method === "GET" && request.url.pathname === "/api/archives/a1",
    ).length;
  const before = archiveLoads();

  // the export holds the archive's lock, so a reload would wait for it and fail with 503
  act(() => {
    window.dispatchEvent(new Event("visibilitychange"));
  });
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(archiveLoads()).toBe(before);

  send({ state: "done", folder: HOME });
  await waitFor(() => expect(archiveLoads()).toBeGreaterThan(before));
});

test("while Start waits for its answer: a second Start, Cancel and Escape do nothing", async () => {
  const requests = stub();
  const answer = globalThis.fetch;
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  vi.stubGlobal("fetch", async (request: Request) => {
    const response = await answer(request);
    if (new URL(request.url).pathname === EXPORTS) {
      await held;
    }
    return response;
  });
  const { dialog } = await openDialog();
  await check(dialog, "TSIMPLE");
  await chooseHome(dialog);

  fireEvent.click(start(dialog));
  expect(start(dialog)).toBeDisabled();
  expect(
    within(dialog).getByRole("button", { name: en.button.cancel }),
  ).toBeDisabled();
  expect(
    within(dialog).getByRole("button", { name: ex.chooseFolder }),
  ).toBeDisabled();
  fireEvent.click(start(dialog));
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(screen.getByRole("dialog", { name: ex.title })).toBe(dialog);

  release();
  expect(await within(dialog).findByRole("progressbar")).toBeInTheDocument();
  expect(posts(requests)).toHaveLength(1);
});

test("without a session Start closes the dialog and shows the session warning", async () => {
  const requests = stub([401, { status: 401 }]);
  const { dialog, router } = await openDialog();
  await check(dialog, "TSIMPLE");
  await chooseHome(dialog);

  fireEvent.click(start(dialog));

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).toBeNull();
  noToken(requests, router);
});

test("a file that exists already: the message names it and the dialog stays open", async () => {
  stub([
    409,
    {
      status: 409,
      type: "urn:siard-suite:export-target-exists",
      detail: "SampleSchema/TSIMPLE.html",
    },
  ]);
  const { dialog } = await openDialog();
  await check(dialog, "TSIMPLE");
  await chooseHome(dialog);

  fireEvent.click(start(dialog));

  expect(
    await within(dialog).findByText(
      ex.targetExists.replace("{{path}}", "SampleSchema/TSIMPLE.html"),
    ),
  ).toBeInTheDocument();
  expect(start(dialog)).toBeEnabled();
  expect(
    within(dialog).getByRole("button", { name: en.button.cancel }),
  ).toBeEnabled();
  expect(
    within(dialog).getByRole("button", { name: ex.chooseFolder }),
  ).toBeEnabled();
});

test("successful export: progress, done, Show in file browser", async () => {
  const requests = stub();
  const { dialog } = await startTsimple();

  send({
    state: "running",
    percent: 50,
    table: "TSIMPLE",
    tablesDone: 0,
    tablesTotal: 1,
  });
  expect(
    within(dialog).getByRole("progressbar", { name: ex.progress }),
  ).toHaveAttribute("aria-valuenow", "50");
  expect(within(dialog).getByText("Exporting TSIMPLE")).toBeInTheDocument();
  expect(within(dialog).getByText("0 of 1 tables")).toBeInTheDocument();

  send({ state: "done", folder: HOME });
  expect(within(dialog).getByText(ex.done)).toBeInTheDocument();
  fireEvent.click(
    within(dialog).getByRole("button", { name: en.fileChooser.reveal }),
  );

  await waitFor(() =>
    expect(
      requests.filter(
        (request) => request.url.pathname === "/api/files/reveal",
      ),
    ).toHaveLength(1),
  );
  expect(
    JSON.parse(
      requests.find((request) => request.url.pathname === "/api/files/reveal")!
        .body,
    ),
  ).toEqual({ path: HOME });
  fireEvent.click(
    within(dialog).getByRole("button", { name: en.button.close }),
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("failed export shows the message and OK", async () => {
  stub();
  const { dialog } = await startTsimple();

  send({ state: "failed", message: "LOB path leaves its folder" });

  expect(
    within(dialog).getByText(/LOB path leaves its folder/),
  ).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: en.button.ok }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("cancel from the dialog: Escape and backdrop do nothing, Cancel sends DELETE and closes on cancelled", async () => {
  const requests = stub();
  const { dialog } = await startTsimple();
  send({
    state: "running",
    percent: 10,
    table: "TSIMPLE",
    tablesDone: 0,
    tablesTotal: 1,
  });

  fireEvent.keyDown(dialog, { key: "Escape" });
  const backdrop = document.querySelector(".MuiBackdrop-root");
  fireEvent.click(backdrop!);
  expect(screen.getByRole("dialog", { name: ex.title })).toBe(dialog);

  fireEvent.click(
    within(dialog).getByRole("button", { name: en.button.cancel }),
  );
  await waitFor(() =>
    expect(
      requests.filter(
        (request) =>
          request.method === "DELETE" &&
          request.url.pathname === `${EXPORTS}/e1`,
      ),
    ).toHaveLength(1),
  );
  expect(screen.getByRole("dialog", { name: ex.title })).toBe(dialog);

  send({ state: "cancelled" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByRole("button", { name: ex.button })).toBeInTheDocument();
});

/** Whether the browser would ask before the tab is reloaded or closed. */
function warnsBeforeUnload() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

test("leaving while exporting asks first: Stay keeps the progress, Leave goes on", async () => {
  stub();
  const { router, dialog } = await startTsimple();
  expect(warnsBeforeUnload()).toBe(true);

  await act(() => router.navigate(-1));
  let leave = await screen.findByRole("dialog", { name: ex.leave.title });
  fireEvent.click(within(leave).getByRole("button", { name: en.button.stay }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: ex.leave.title })).toBeNull(),
  );
  expect(router.state.location.pathname).toBe("/archives/a1");
  expect(within(dialog).getByRole("progressbar")).toBeInTheDocument();

  await act(() => router.navigate(-1));
  leave = await screen.findByRole("dialog", { name: ex.leave.title });
  fireEvent.click(within(leave).getByRole("button", { name: ex.leave.leave }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(warnsBeforeUnload()).toBe(false);
});

test("export ends while the leave dialog is open: the result is shown, leaving no longer asks", async () => {
  stub();
  const { router, dialog } = await startTsimple();
  await act(() => router.navigate(-1));
  await screen.findByRole("dialog", { name: ex.leave.title });

  send({ state: "done", folder: HOME });
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: ex.leave.title })).toBeNull(),
  );
  expect(router.state.location.pathname).toBe("/archives/a1");
  expect(within(dialog).getByText(ex.done)).toBeInTheDocument();
  expect(warnsBeforeUnload()).toBe(false);

  await act(() => router.navigate(-1));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
});

test("session lost while running: the page shows the session warning", async () => {
  const requests = stub(undefined, {
    "GET /api/system/info": [401, { status: 401 }],
  });
  const { router } = await startTsimple();
  send({
    state: "running",
    percent: 10,
    table: "TSIMPLE",
    tablesDone: 0,
    tablesTotal: 1,
  });

  act(() => stream().refuse());

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(warnsBeforeUnload()).toBe(false);
  noToken(requests, router);
});

test.each(Object.entries({ de, en, fr, it }))(
  "the dialog in %s shows no raw keys",
  async (language, texts) => {
    await i18n.changeLanguage(language);
    stub();
    renderAt("/archives/a1");
    fireEvent.click(
      await screen.findByRole("button", { name: texts.export.button }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: texts.export.title,
    });
    await within(dialog).findAllByRole("checkbox");

    expect(dialog.textContent).not.toMatch(/export\.\w/);
    expect(within(dialog).getByText(texts.export.noFolder)).toBeInTheDocument();
  },
);
