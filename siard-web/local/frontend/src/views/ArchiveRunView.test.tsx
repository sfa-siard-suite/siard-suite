import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, onTestFinished, test } from "vitest";
import { i18n } from "@siard-web/shared";
import de from "@siard-web/shared/i18n/de.json";
import en from "@siard-web/shared/i18n/en.json";
import fr from "@siard-web/shared/i18n/fr.json";
import it from "@siard-web/shared/i18n/it.json";
import { renderAt } from "../test/render";
import { type Answer, type Routes, stubRoutes } from "../test/routes";
import { FakeEventSource } from "../test/setup";

// Spec local-web-archive-run: the run's page

const PAGE = "/archive/run/r1";
const RUN = "/api/archive-runs/r1";
const texts = en.archiveRun;
const connection = {
  dbmsId: "postgresql",
  values: { host: "db.example.org" },
  name: "",
};

const RUNNING = {
  state: "running",
  phase: "records",
  percent: 58,
  schema: "public",
  table: "orders",
  tablesDone: 3,
  tablesTotal: 12,
  cancelling: false,
};
const DONE = { state: "done", records: 12345 };
const CANCELLED = { state: "cancelled" };
const failed = (problem: string) => ({
  state: "failed",
  problem,
  schema: "public",
  table: "orders",
});

/** As the agent sends it: a value that was not entered is null. */
const run = {
  runId: "r1",
  previewId: "p1",
  dbName: "mydb",
  kind: "full",
  requestedPath: "/data/mydb.siard",
  path: "/data/mydb.siard",
  metadata: {
    description: null,
    dataOwner: "City archive",
    dataOriginTimespan: "1998-2020",
    archiver: null,
    archiverContact: null,
  },
  storeLobsExternally: false,
  lobParentFolder: null,
  viewsAsTables: false,
  seen: false,
  state: RUNNING as object,
  tables: [] as object[],
  writtenLobFolder: null,
};
const doneRun = {
  ...run,
  state: DONE,
  tables: [
    { schema: "public", table: "customer", records: 1200 },
    { schema: "public", table: "orders", records: 11145 },
  ],
};
const savedMetadata = {
  ...run,
  kind: "metadata",
  state: { state: "done", records: null },
};

const agent: Routes = {
  "GET /api/system/info": [200, { appVersion: "2.2", javaVersion: "21" }],
  "GET /api/archives/a1": [
    200,
    {
      dbName: "mydb",
      dataOwner: "(...)",
      dataOriginTimespan: "(...)",
      schemas: [],
    },
  ],
};

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

/** Opens the run's page; `answer` changes what the agent says about the run from then on. */
function openPage(first: object, routes: Routes = {}) {
  let answer: Answer = [200, first];
  const requests = stubRoutes({
    ...agent,
    [`GET ${RUN}`]: () => answer,
    ...routes,
  });
  const view = renderAt({ pathname: PAGE, state: connection });
  return {
    ...view,
    requests,
    answer: (next: Answer) => (answer = next),
    sent: (method: string) =>
      requests
        .filter((request) => request.method === method)
        .map(({ url, body }) => [
          url.pathname,
          body ? (JSON.parse(body) as unknown) : null,
        ]),
  };
}

/** The agent reports the run's state on the window's event stream. */
function report(state: object) {
  const { runId, dbName, kind, path, seen } = run;
  act(() =>
    FakeEventSource.find("/api/events")!.message({
      type: "archiveRun",
      run: { runId, dbName, kind, path, seen, state },
    }),
  );
}

async function previewReady(previewId = "p1") {
  const events = `/api/database-previews/${previewId}/events`;
  await waitFor(() => expect(FakeEventSource.find(events)).toBeDefined());
  act(() =>
    FakeEventSource.find(events)!.emit("state", {
      state: "ready",
      archiveId: "a1",
    }),
  );
}

const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const actions = () =>
  within(screen.getByTestId("wizard-actions"))
    .queryAllByRole("button")
    .map((action) => action.textContent);

function focusWindow() {
  act(() => {
    window.dispatchEvent(new Event("visibilitychange"));
  });
}

/** Nothing of the run is on the page. */
function expectNoRun() {
  for (const text of ["mydb", "orders", "customer", "City", "%", "12,345"]) {
    expect(document.body).not.toHaveTextContent(text);
  }
}

describe("Run page while running", () => {
  // also "Archiving step active" and "Run page action bar" of local-web-archive-wizard
  test("Progress is shown", async () => {
    const { answer } = openPage(run);
    expect(
      await screen.findByRole("progressbar", { name: texts.progress }),
    ).toHaveAttribute("aria-valuenow", "58");
    expect(
      screen.getByRole("heading", { name: "Archiving mydb" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Archiving public.orders")).toBeInTheDocument();
    expect(screen.getByText("58 %")).toBeInTheDocument();
    expect(screen.getByText("3 of 12 tables")).toBeInTheDocument();
    expect(actions()).toEqual([en.button.cancel]);

    const stepper = within(screen.getByTestId("archive-stepper"));
    expect(
      stepper.getByText(en.archiveWizard.run).closest("[aria-current=step]"),
    ).not.toBeNull();
    for (const title of [
      en.archiveWizard.selectConnection,
      en.archiveWizard.connectionDetails,
      en.archiveWizard.preview,
      en.archiveWizard.metadata,
    ]) {
      expect(stepper.getByText(title)).toHaveClass("Mui-completed");
    }

    answer([200, doneRun]);
    report(DONE);
    await screen.findByRole("heading", { name: texts.done });
    expect(actions()).toEqual([texts.open, en.open.home]);
  });

  test("the progress follows the window's event stream without a request", async () => {
    const { requests } = openPage(run);
    await screen.findByText("58 %");
    const before = requests.length;
    report({ ...RUNNING, percent: 61, table: "invoice", tablesDone: 4 });
    expect(screen.getByText("61 %")).toBeInTheDocument();
    expect(screen.getByText("Archiving public.invoice")).toBeInTheDocument();
    expect(screen.getByText("4 of 12 tables")).toBeInTheDocument();
    expect(requests).toHaveLength(before);
  });

  test("Structure is read", async () => {
    // the table is named by the agent, but the page shows none in this phase
    openPage({
      ...run,
      state: { ...RUNNING, phase: "structure", percent: 40 },
    });
    expect(
      await screen.findByText("Reading the database structure"),
    ).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "40",
    );
    expect(document.body).not.toHaveTextContent("orders");
    expect(document.body).not.toHaveTextContent("12 tables");
  });

  test("the file is completed after the last table", async () => {
    openPage({
      ...run,
      state: {
        ...RUNNING,
        percent: 100,
        schema: null,
        table: null,
        tablesDone: 12,
      },
    });
    expect(await screen.findByText(texts.finishing)).toBeInTheDocument();
    expect(screen.getByText("12 of 12 tables")).toBeInTheDocument();
  });

  test("Metadata is saved", async () => {
    openPage({
      ...run,
      kind: "metadata",
      state: {
        ...RUNNING,
        phase: "saving",
        percent: 0,
        schema: null,
        table: null,
        tablesDone: 0,
        tablesTotal: 0,
      },
    });
    expect(await screen.findByText("Saving metadata")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "mydb" })).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).not.toHaveAttribute(
      "aria-valuenow",
    );
    expect(document.body).not.toHaveTextContent("%");
    expect(document.body).not.toHaveTextContent("tables");
  });

  test("Reload and window focus", async () => {
    const { requests, answer, sent } = openPage(run);
    await screen.findByText("58 %");
    answer([200, { ...run, state: { ...RUNNING, percent: 70 } }]);
    focusWindow();
    expect(await screen.findByText("70 %")).toBeInTheDocument();
    expect(sent("DELETE")).toEqual([]);

    // the agent does not answer: the run that is known stays
    answer([500, { status: 500 }]);
    const before = requests.length;
    focusWindow();
    await waitFor(() => expect(requests.length).toBeGreaterThan(before));
    await act(async () => {});
    expect(screen.getByText("70 %")).toBeInTheDocument();
  });

  test("Another window cancels the run", async () => {
    const { answer, router, sent } = openPage(run);
    await screen.findByText("58 %");
    answer([200, { ...run, state: CANCELLED }]);
    report(CANCELLED);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/archive/metadata/p1"),
    );
    await previewReady();
    expect(await screen.findByDisplayValue("City archive")).toBeInTheDocument();
    expect(screen.getByDisplayValue("1998-2020")).toBeInTheDocument();
    expect(router.state.location.state).toEqual(connection);
    expect(sent("DELETE")).toEqual([]);
  });

  test("Unknown run", async () => {
    const { router } = openPage(run, {
      [`GET ${RUN}`]: [404, { status: 404 }],
    });
    expect(await screen.findByText(texts.gone)).toBeInTheDocument();
    expect(actions()).toEqual([en.open.home]);
    click(en.open.home);
    expect(router.state.location.pathname).toBe("/");
  });

  // also "Result without a session" and "Failure without a session"
  test.each([
    ["running", run],
    ["done", doneRun],
    ["failed", { ...run, state: failed("disk-full") }],
  ])("Run page without a session, run %s", async (_state, shown) => {
    const { answer, requests, router } = openPage(shown);
    await screen.findByRole("heading", { level: 1 });
    answer([401, { status: 401 }]);
    focusWindow();
    expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
    expectNoRun();
    expect(document.body).not.toHaveTextContent("The disk is full");
    expect(router.state.location.search).toBe("");
    expect(requests.some(({ url }) => url.search.includes("token"))).toBe(
      false,
    );
  });
});

describe("Cancel on the run page", () => {
  const confirm = () => {
    click(en.button.cancel);
    click(en.archiveWizard.cancelConfirm);
  };

  test("Confirmed cancel", async () => {
    const { answer, router, sent } = openPage(run, {
      [`DELETE ${RUN}`]: [204],
    });
    await screen.findByText("58 %");
    confirm();
    expect(await screen.findByText("Cancelling…")).toBeInTheDocument();
    expect(sent("DELETE")).toEqual([[RUN, null]]);
    expect(router.state.location.pathname).toBe(PAGE);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(button(en.button.cancel)).toBeDisabled();

    answer([200, { ...run, state: CANCELLED }]);
    report(CANCELLED);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/archive/metadata/p1"),
    );
    // the dialog does not follow to the next page
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("Dismissed cancel", async () => {
    const { sent } = openPage(run);
    await screen.findByText("58 %");
    click(en.button.cancel);
    click(en.button.stay);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent("DELETE")).toEqual([]);
    expect(screen.getByText("58 %")).toBeInTheDocument();
  });

  test("Run ends while the dialog is open", async () => {
    const { answer } = openPage(run);
    await screen.findByText("58 %");
    click(en.button.cancel);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    answer([200, doneRun]);
    report(DONE);
    expect(
      await screen.findByRole("heading", { name: texts.done }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("Cancel after the session was lost", async () => {
    openPage(run, { [`DELETE ${RUN}`]: [401, { status: 401 }] });
    await screen.findByText("58 %");
    confirm();
    expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
    expectNoRun();
  });

  test("a cancel the agent could not take can be repeated", async () => {
    openPage(run, { [`DELETE ${RUN}`]: [500, { status: 500 }] });
    await screen.findByText("58 %");
    confirm();
    await waitFor(() => expect(button(en.button.cancel)).toBeEnabled());
    expect(screen.queryByText(texts.cancelling)).toBeNull();
  });
});

describe("Result of a run", () => {
  test("Result of a full run", async () => {
    await i18n.changeLanguage("de");
    openPage(doneRun);
    await screen.findByRole("heading", { name: de.archiveRun.done });
    expect(
      screen.getByText("Archivierte Datensätze: 12.345"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("table", { name: de.archiveRun.tables }))
        .getAllByRole("row")
        .slice(1)
        .map((row) => row.textContent),
    ).toEqual(["public.customer1.200", "public.orders11.145"]);
    expect(screen.getByText("/data/mydb.siard")).toBeInTheDocument();
  });

  test.each([
    [
      "next to the archive",
      null,
      "/data/mydb_lobs",
      "If you move the archive, move this folder with it. Do not rename the folder.",
    ],
    [
      "in another folder",
      "/mnt/share/lobs",
      "/mnt/share/lobs/mydb_lobs",
      "The archive stores its exact path. If you move or rename the folder, the archive no longer finds the large objects.",
    ],
  ])(
    "Folder for large objects in the result, %s",
    async (_place, lobParentFolder, writtenLobFolder, hint) => {
      openPage({
        ...doneRun,
        storeLobsExternally: true,
        lobParentFolder,
        writtenLobFolder,
      });
      expect(await screen.findByText(writtenLobFolder)).toBeInTheDocument();
      expect(screen.getByText(hint)).toBeInTheDocument();
    },
  );

  test("Result without large objects", async () => {
    openPage({ ...doneRun, storeLobsExternally: true });
    await screen.findByRole("heading", { name: texts.done });
    expect(screen.queryByText(en.archiveMetadata.lobFolder)).toBeNull();
    expect(
      screen.queryByText(texts.differentName, { exact: false }),
    ).toBeNull();
  });

  test.each([
    ["de", de],
    ["fr", fr],
    ["it", it],
    ["en", en],
  ])("Saved under a different name, in %s", async (language, messages) => {
    await i18n.changeLanguage(language);
    openPage({ ...doneRun, path: "/data/mydb_2.siard" });
    expect(await screen.findByText("/data/mydb_2.siard")).toBeInTheDocument();
    expect(
      screen.getByText(
        messages.archiveRun.differentName.replace("{{name}}", "mydb.siard"),
      ),
    ).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/archiveRun\.|\{\{/);
  });

  test.each([
    [204, null],
    [503, en.fileChooser.error.revealFailed],
    [404, texts.fileNotFound],
  ])("Show in file browser, answered %i", async (status, message) => {
    const { sent, router } = openPage(doneRun, {
      "POST /api/files/reveal": [status, { status }],
    });
    await screen.findByRole("heading", { name: texts.done });
    click(en.fileChooser.reveal);
    await waitFor(() =>
      expect(sent("POST")).toEqual([
        ["/api/files/reveal", { path: "/data/mydb.siard" }],
      ]),
    );
    if (message === null) {
      await act(async () => {});
      expect(screen.queryByRole("alert")).toBeNull();
    } else {
      expect(await screen.findByText(message)).toBeInTheDocument();
    }
    expect(router.state.location.pathname).toBe(PAGE);
  });

  test.each([
    [204, null],
    [503, en.fileChooser.error.revealFailed],
    [404, texts.folderNotFound],
  ])(
    "Show the folder for large objects in the file browser, answered %i",
    async (status, message) => {
      const { sent } = openPage(
        {
          ...doneRun,
          storeLobsExternally: true,
          writtenLobFolder: "/data/mydb_lobs",
        },
        { "POST /api/files/reveal": [status, { status }] },
      );
      await screen.findByRole("heading", { name: texts.done });
      const [ofFile, ofFolder] = screen.getAllByRole("button", {
        name: en.fileChooser.reveal,
      });
      // the same name, so the description says what is shown
      expect(ofFile).toHaveAccessibleDescription(texts.location);
      expect(ofFolder).toHaveAccessibleDescription(
        en.archiveMetadata.lobFolder,
      );

      fireEvent.click(ofFolder);
      await waitFor(() =>
        expect(sent("POST")).toEqual([
          ["/api/files/reveal", { path: "/data/mydb_lobs" }],
        ]),
      );
      if (message === null) {
        await act(async () => {});
        expect(screen.queryByRole("alert")).toBeNull();
      } else {
        expect(await screen.findByText(message)).toBeInTheDocument();
      }
    },
  );

  // that the file is then in the recent files is the agent's part (ArchiveFilesResource)
  test("Open the archive", async () => {
    const { sent, router } = openPage(doneRun, {
      "POST /api/archive-files": [201, { archiveId: "a7" }],
    });
    await screen.findByRole("heading", { name: texts.done });
    click(texts.open);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/archives/a7"),
    );
    expect(sent("POST")).toEqual([
      ["/api/archive-files", { path: "/data/mydb.siard" }],
    ]);
  });

  test.each([
    [404, texts.fileNotFound],
    [422, en.inspect.cannotOpen],
    [429, en.inspect.tooMany],
  ])(
    "Open archive answered %i stays on the page", // also "File moved meanwhile"
    async (status, message) => {
      const { router } = openPage(doneRun, {
        "POST /api/archive-files": [status, { status }],
      });
      await screen.findByRole("heading", { name: texts.done });
      click(texts.open);
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(PAGE);
      await waitFor(() => expect(button(texts.open)).toBeEnabled());
    },
  );

  test("Open archive after the session was lost", async () => {
    openPage(doneRun, {
      "POST /api/archive-files": [401, { status: 401 }],
    });
    await screen.findByRole("heading", { name: texts.done });
    click(texts.open);
    expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
    expectNoRun();
  });

  test("Result of saving the metadata", async () => {
    const { router } = openPage(savedMetadata);
    expect(
      await screen.findByRole("heading", { name: "Metadata saved" }),
    ).toBeInTheDocument();
    expect(screen.getByText("/data/mydb.siard")).toBeInTheDocument();
    expect(
      screen.queryByText(texts.recordsArchived.split("{{")[0].trim(), {
        exact: false,
      }),
    ).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
    expect(actions()).toEqual([texts.backToMetadata, texts.open, en.open.home]);
    click(texts.backToMetadata);
    expect(router.state.location.pathname).toBe("/archive/metadata/p1");
    await previewReady();
    expect(await screen.findByDisplayValue("City archive")).toBeInTheDocument();
    expect(button(en.archiveMetadata.archiveDatabase)).not.toHaveAttribute(
      "aria-disabled",
    );
  });
});

describe("Failure is shown", () => {
  test.each([
    ["de", de, "Der Datenträger ist voll."],
    ["fr", fr, "Le disque est plein."],
    ["it", it, "Il disco è pieno."],
    ["en", en, "The disk is full."],
  ])("Reason and way back in %s", async (language, messages, reason) => {
    onTestFinished(async () => {
      await i18n.changeLanguage("en");
    });
    await i18n.changeLanguage(language);
    openPage({ ...run, state: failed("disk-full") });
    expect(
      await screen.findByRole("heading", { name: messages.archiveRun.failed }),
    ).toBeInTheDocument();
    expect(screen.getByText(reason)).toBeInTheDocument();
    expect(screen.getByText(/public\.orders/)).toBeInTheDocument();
    expect(screen.getByText(messages.archiveRun.noFile)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/archiveRun\.|\{\{/);
    expect(actions()).toEqual([
      messages.open.home,
      messages.archiveRun.backToMetadata,
    ]);
    expect(button(messages.archiveRun.backToMetadata)).toHaveClass(
      "MuiButton-contained",
    );
  });

  test("Other failure", async () => {
    openPage({
      ...run,
      state: { state: "failed", problem: "other", schema: null, table: null },
    });
    expect(
      await screen.findByText(texts.problem.other, { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: texts.showLog })).toHaveAttribute(
      "href",
      "/log",
    );
    expect(screen.queryByText(/This happened while/)).toBeNull();
  });
});

describe("Entered values return after a run", () => {
  const failedRun = {
    ...run,
    viewsAsTables: true,
    storeLobsExternally: true,
    lobParentFolder: "/mnt/share",
    metadata: { ...run.metadata, archiver: "A. Archivist" },
    state: failed("connection-lost"),
  };

  // the page is opened with an empty draft, as after leaving the wizard or a reload
  test("Back after leaving the wizard", async () => {
    openPage(failedRun);
    await screen.findByRole("heading", { name: texts.failed });
    click(texts.backToMetadata);
    await previewReady();
    expect(await screen.findByDisplayValue("City archive")).toBeInTheDocument();
    expect(screen.getByDisplayValue("1998-2020")).toBeInTheDocument();
    expect(screen.getByDisplayValue("A. Archivist")).toBeInTheDocument();
    expect(screen.getByText("/mnt/share")).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: en.archiveMetadata.viewsAsTables }),
    ).toBeChecked();
  });

  test("Preview closed by the failure", async () => {
    openPage(failedRun);
    await screen.findByRole("heading", { name: texts.failed });
    click(texts.backToMetadata);
    act(() =>
      FakeEventSource.find("/api/database-previews/p1/events")!.refuse(),
    );
    const list = await screen.findByLabelText(en.archiveMetadata.enteredValues);
    expect(list).toHaveTextContent("Data ownerCity archive");
    expect(
      screen.getByText(en.archiveMetadata.previewClosed),
    ).toBeInTheDocument();
  });

  test("values changed after a failure are not replaced by the run's", async () => {
    const { router } = openPage(failedRun);
    await screen.findByRole("heading", { name: texts.failed });
    click(texts.backToMetadata);
    await previewReady();
    fireEvent.change(await screen.findByDisplayValue("City archive"), {
      target: { value: "Town archive" },
    });
    await act(() => router.navigate(-1));
    await screen.findByRole("heading", { name: texts.failed });
    click(texts.backToMetadata);
    await previewReady();
    expect(await screen.findByDisplayValue("Town archive")).toBeInTheDocument();
  });

  test("a successful full run clears them", async () => {
    const { answer, router } = openPage(run);
    await screen.findByText("58 %");
    answer([200, doneRun]);
    report(DONE);
    await screen.findByRole("heading", { name: texts.done });
    await act(() => router.navigate("/archive/metadata/p1"));
    act(() =>
      FakeEventSource.find("/api/database-previews/p1/events")!.refuse(),
    );
    expect(
      await screen.findByText(en.databasePreview.gone),
    ).toBeInTheDocument();
    // without the clearing, the list of entered values would show it
    expect(document.body).not.toHaveTextContent("City archive");
  });

  test("a draft of another preview is replaced by the run's values", async () => {
    const { router } = openPage(failedRun);
    await screen.findByRole("heading", { name: texts.failed });
    await act(() => router.navigate("/archive/metadata/p2"));
    await previewReady("p2");
    fireEvent.change(
      await screen.findByLabelText(
        new RegExp(`^${en.archiveMetadata.dataOwner}`),
      ),
      { target: { value: "Other owner" } },
    );
    await act(() => router.navigate(PAGE));
    await screen.findByRole("heading", { name: texts.failed });
    click(texts.backToMetadata);
    await previewReady();
    expect(await screen.findByDisplayValue("City archive")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("Other owner")).toBeNull();
  });

  test("looking at the run keeps a draft of another preview", async () => {
    const { router } = openPage({ ...failedRun, seen: true });
    await screen.findByRole("heading", { name: texts.failed });
    await act(() => router.navigate("/archive/metadata/p2"));
    await previewReady("p2");
    fireEvent.change(
      await screen.findByLabelText(
        new RegExp(`^${en.archiveMetadata.dataOwner}`),
      ),
      { target: { value: "Other owner" } },
    );
    await act(() => router.navigate(PAGE));
    await screen.findByRole("heading", { name: texts.failed });
    await act(() => router.navigate(-1));
    await previewReady("p2");
    expect(await screen.findByDisplayValue("Other owner")).toBeInTheDocument();
  });

  test("Nothing in browser storage", async () => {
    openPage(failedRun);
    await screen.findByRole("heading", { name: texts.failed });
    const stored = [localStorage, sessionStorage]
      .flatMap((storage) => Object.entries({ ...storage }))
      .join();
    for (const value of ["City archive", "1998-2020", "Archivist", "/mnt"]) {
      expect(stored).not.toContain(value);
    }
  });

  // "Values are not returned without a session" is the agent's part (ArchiveRunsResourceTest)
});
