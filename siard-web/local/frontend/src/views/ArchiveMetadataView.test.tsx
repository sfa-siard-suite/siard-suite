import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { i18n } from "@siard-web/shared";
import de from "@siard-web/shared/i18n/de.json";
import en from "@siard-web/shared/i18n/en.json";
import fr from "@siard-web/shared/i18n/fr.json";
import it from "@siard-web/shared/i18n/it.json";
import { reportRun } from "../test/archiveRun";
import { renderAt } from "../test/render";
import { type Answer, type Routes, stubRoutes } from "../test/routes";
import { FakeEventSource } from "../test/setup";

// Spec local-web-archive-metadata-step

const METADATA = "/archive/metadata/p1";
const formState = { dbmsId: "postgresql", values: { host: "db" }, name: "" };
const routes: Routes = {
  "GET /api/system/info": [200, { appVersion: "2.2", javaVersion: "21" }],
  "DELETE /api/database-previews/p1": [204],
  "GET /api/archives/a1": [200, { dbName: "shop", schemas: [] }],
};

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

function send(state: unknown) {
  act(() =>
    FakeEventSource.find("/api/database-previews/p1/events")!.emit(
      "state",
      state,
    ),
  );
}

test("shows the progress of a preview that is still loading", () => {
  stubRoutes(routes);
  renderAt({ pathname: METADATA, state: formState });
  send({ state: "loading", percent: 40 });
  expect(
    screen.getByRole("progressbar", { name: en.databasePreview.progress }),
  ).toHaveAttribute("aria-valuenow", "40");
});

test.each([
  [401, en.session.missing],
  [404, en.databasePreview.gone],
])("an archive answered %i shows its message", async (status, message) => {
  stubRoutes({ ...routes, "GET /api/archives/a1": [status, { status }] });
  renderAt({ pathname: METADATA, state: formState });
  send({ state: "ready", archiveId: "a1" });
  expect(await screen.findByText(message)).toBeInTheDocument();
});

test("Back returns to the preview without closing it", () => {
  const requests = stubRoutes(routes);
  const { router } = renderAt({ pathname: METADATA, state: formState });
  send({ state: "ready", archiveId: "a1" });

  fireEvent.click(screen.getByRole("button", { name: en.archiveWizard.back }));

  expect(router.state.location.pathname).toBe("/archive/preview/p1");
  expect(router.state.location.state).toEqual(formState);
  expect(requests.some((request) => request.method === "DELETE")).toBe(false);
});

test("a confirmed Cancel closes the preview", async () => {
  const requests = stubRoutes(routes);
  const { router } = renderAt({ pathname: METADATA, state: formState });
  send({ state: "ready", archiveId: "a1" });

  fireEvent.click(screen.getByRole("button", { name: en.button.cancel }));
  fireEvent.click(
    screen.getByRole("button", { name: en.archiveWizard.cancelConfirm }),
  );

  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(
    requests.filter((request) => request.method === "DELETE"),
  ).toHaveLength(1);
});

const LOB_FOLDER = "/data/Large Objects";
const TARGET = `${LOB_FOLDER}/customers_db.siard`;
const texts = en.archiveMetadata;
const values = {
  host: "db.example.org",
  port: "5432",
  dbName: "customers_db",
  user: "clerk",
};
const connection = { dbmsId: "postgresql", values, name: "" };
const archive = {
  dbName: "customers_db",
  dataOwner: "(...)",
  dataOriginTimespan: "(...)",
  schemas: [],
};
const OK: Answer = [200, archive];

/** The agent with a preview of customers_db, and one folder that holds an earlier target file. */
const agent: Routes = {
  ...routes,
  "GET /api/dbms": [
    200,
    [
      {
        id: "postgresql",
        name: "PostgreSQL",
        kind: "server",
        fields: ["host", "port", "dbName", "user", "password"].map((key) => ({
          key,
          type: key === "password" ? "password" : "text",
          required: key !== "password",
        })),
      },
    ],
  ],
  "GET /api/archives/a1": OK,
  "GET /api/files/places": [200, [{ kind: "home", path: LOB_FOLDER }]],
  "GET /api/files": [
    200,
    { path: LOB_FOLDER, parent: "/data", truncated: false, entries: [] },
  ],
  "GET /api/files/entry": ({ url }) => {
    const path = url.searchParams.get("path");
    if (path === LOB_FOLDER) {
      return [
        200,
        { path, name: "Large Objects", folder: true, writable: true },
      ];
    }
    return path === TARGET
      ? [200, { path, name: "customers_db.siard", folder: false }]
      : [404, { status: 404 }];
  },
};

/** Opens the page of a ready preview; `answer` changes what the archive request gets from then on. */
async function openPage(overrides: Routes = {}) {
  let archiveAnswer = (overrides["GET /api/archives/a1"] as Answer) ?? OK;
  const requests = stubRoutes({
    ...agent,
    ...overrides,
    "GET /api/archives/a1": () => archiveAnswer,
  });
  const view = renderAt({ pathname: METADATA, state: connection });
  send({ state: "ready", archiveId: "a1" });
  await screen.findByRole("heading", { name: texts.database });
  return {
    ...view,
    requests,
    answer: (next: Answer) => (archiveAnswer = next),
  };
}

const field = (label: string) =>
  screen.getByRole("textbox", { name: new RegExp(`^${label}`) });

const lobFolder = () =>
  screen.getByRole("checkbox", { name: texts.storeLobsExternally });

/** Without a folder the box is unchecked and the help text says where large objects go. */
function expectNoFolder() {
  expect(lobFolder()).not.toBeChecked();
  expect(lobFolder()).toHaveAccessibleDescription(
    "Otherwise they are stored in the archive file.",
  );
  for (const name of [
    texts.chooseOtherFolder,
    texts.changeFolder,
    texts.nextToArchive,
  ]) {
    expect(screen.queryByRole("button", { name })).toBeNull();
  }
  expect(screen.queryByText(LOB_FOLDER)).toBeNull();
}

function expectNextToArchive() {
  expect(lobFolder()).toBeChecked();
  expect(lobFolder()).toHaveAccessibleDescription(
    "The folder will be created next to the archive file. If you move the archive, move this folder with it. Do not rename the folder.",
  );
  expect(button(texts.chooseOtherFolder)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: texts.changeFolder })).toBeNull();
  expect(
    screen.queryByRole("button", { name: texts.nextToArchive }),
  ).toBeNull();
}

function expectFolder() {
  expect(lobFolder()).toBeChecked();
  expect(lobFolder()).toHaveAccessibleDescription(
    `${LOB_FOLDER} A folder for this archive will be created there. The archive stores its exact path. If you move or rename the folder, the archive no longer finds the large objects.`,
  );
  expect(button(texts.changeFolder)).toBeInTheDocument();
  expect(button(texts.nextToArchive)).toBeInTheDocument();
}

function enter(label: string, value: string) {
  fireEvent.change(field(label), { target: { value } });
}

function fillMandatory() {
  enter(texts.dataOwner, "City archive");
  enter(texts.dataOriginTimespan, "1998-2020");
}

const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));

function focusWindow() {
  act(() => {
    window.dispatchEvent(new Event("visibilitychange"));
  });
}

const archiveRequests = (requests: { url: URL }[]) =>
  requests.filter(({ url }) => url.pathname === "/api/archives/a1");

/** Chooses LOB_FOLDER; the box must be checked. */
async function chooseFolder() {
  click(texts.chooseOtherFolder);
  const confirm = await screen.findByRole("button", {
    name: en.fileChooser.chooseFolder,
  });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  // the chooser hides the page from the accessibility tree until it is closed
  await chooserClosed();
  expectFolder();
}

async function cancelChooser() {
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: en.button.cancel,
    }),
  );
  await chooserClosed();
}

async function chooserClosed() {
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

const ACTIONS = [texts.archiveDatabase, texts.saveMetadataOnly];

const STARTED: Answer = [202, { runId: "r1" }];

/** Activates the action, chooses the existing TARGET and confirms replacing it. */
async function chooseTarget(action: string) {
  click(action);
  const save = within(await screen.findByRole("dialog")).getByRole("button", {
    name: en.button.save,
  });
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
  fireEvent.click(
    await screen.findByRole("button", { name: en.fileChooser.replaceConfirm }),
  );
  await waitFor(() =>
    expect(screen.queryByLabelText(en.fileChooser.name)).toBeNull(),
  );
}

/** The bodies of the requests that start a run. */
const starts = (requests: { method: string; url: URL; body: string }[]) =>
  requests
    .filter(
      ({ method, url }) =>
        method === "POST" && url.pathname === "/api/archive-runs",
    )
    .map(({ body }) => JSON.parse(body) as Record<string, unknown>);

function expectNoEnteredValue() {
  expect(screen.queryByDisplayValue("City archive")).toBeNull();
  expect(document.body).not.toHaveTextContent("City archive");
}

describe("Fields", () => {
  test("Fields of a new preview", async () => {
    await openPage();
    expect(field(texts.dbName)).toHaveValue("customers_db");
    expect(field(texts.dbName)).toHaveAttribute("readonly");
    expect(field(texts.dataOwner)).toHaveValue("");
    expect(field(texts.dataOriginTimespan)).toHaveValue("");
    expectNoFolder();
    expect(
      screen.getByRole("checkbox", { name: texts.viewsAsTables }),
    ).not.toBeChecked();
  });

  test("the archive's other values are filled in", async () => {
    await openPage({
      "GET /api/archives/a1": [
        200,
        { ...archive, dataOwner: "Town", description: "(...)", archiver: "A" },
      ],
    });
    expect(field(texts.dataOwner)).toHaveValue("Town");
    // siard-api writes the placeholder for mandatory values only
    expect(field(texts.description)).toHaveValue("(...)");
    expect(field(texts.archiver)).toHaveValue("A");
  });

  test("Entered values are not overwritten by a reload", async () => {
    const { requests } = await openPage();
    enter(texts.dataOwner, "City archive");
    focusWindow();
    await waitFor(() => expect(archiveRequests(requests)).toHaveLength(2));
    expect(field(texts.dataOwner)).toHaveValue("City archive");
  });

  // also "No fields without a session" and "No options without a session"
  test("Metadata page without a session", async () => {
    const requests = stubRoutes({
      ...agent,
      "GET /api/archives/a1": [401, { status: 401 }],
    });
    const { router } = renderAt({ pathname: METADATA, state: connection });
    send({ state: "ready", archiveId: "a1" });
    expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByText(/^These options only apply to/)).toBeNull();
    expect(router.state.location.search).toBe("");
    expect(requests.some(({ url }) => url.search.includes("token"))).toBe(
      false,
    );
  });

  test("Archive cannot be loaded", async () => {
    stubRoutes({ ...agent, "GET /api/archives/a1": [500, { status: 500 }] });
    renderAt({ pathname: METADATA, state: connection });
    send({ state: "ready", archiveId: "a1" });
    expect(
      await screen.findByText(en.databasePreview.problem.other),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(
      screen.queryByRole("button", { name: texts.archiveDatabase }),
    ).toBeNull();
  });

  test("a failed reload keeps the form and its values", async () => {
    const { requests, answer } = await openPage();
    enter(texts.dataOwner, "City archive");
    answer([500, { status: 500 }]);
    focusWindow();
    await waitFor(() => expect(archiveRequests(requests)).toHaveLength(2));
    await act(async () => {});
    expect(field(texts.dataOwner)).toHaveValue("City archive");
  });
});

describe("Mandatory fields", () => {
  // also "Metadata step action bar" of local-web-archive-wizard
  test("Page opens without errors", async () => {
    await openPage();
    expect(screen.queryByText(en.archive.edit.mandatory)).toBeNull();
    expect(
      within(screen.getByTestId("wizard-actions"))
        .getAllByRole("button")
        .map((action) => action.textContent),
    ).toEqual([
      en.archiveWizard.back,
      en.button.cancel,
      texts.saveMetadataOnly,
      texts.archiveDatabase,
    ]);
    for (const name of ACTIONS) {
      expect(button(name)).toHaveAttribute("aria-disabled", "true");
      act(() => button(name).focus());
      expect(await screen.findByRole("tooltip")).toHaveTextContent(
        en.archive.edit.fillMandatory,
      );
      act(() => button(name).blur());
      await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
    }
  });

  test("Mandatory field left empty", async () => {
    await openPage();
    enter(texts.dataOwner, "   ");
    expect(screen.queryByText(en.archive.edit.mandatory)).toBeNull();
    fireEvent.blur(field(texts.dataOwner));
    expect(field(texts.dataOwner)).toHaveAccessibleDescription(
      en.archive.edit.mandatory,
    );
    expect(field(texts.dataOriginTimespan)).toHaveAttribute(
      "aria-invalid",
      "false",
    );
    // now only the spaces in the data owner keep the actions disabled
    enter(texts.dataOriginTimespan, "1998-2020");
    ACTIONS.forEach((name) =>
      expect(button(name)).toHaveAttribute("aria-disabled", "true"),
    );
    ACTIONS.forEach(click);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("All mandatory fields filled", async () => {
    await openPage();
    fillMandatory();
    for (const name of ACTIONS) {
      expect(button(name)).toBeEnabled();
      expect(button(name)).not.toHaveAttribute("aria-disabled");
      act(() => button(name).focus());
      expect(screen.queryByRole("tooltip")).toBeNull();
    }
  });
});

describe("Archiving options", () => {
  test("Line shown", async () => {
    await openPage();
    const line =
      "These options only apply to Archive database, not to Save metadata only.";
    const options = within(screen.getByRole("region", { name: texts.options }));
    expect(options.getByText(line).previousElementSibling).toHaveTextContent(
      texts.options,
    );
    fireEvent.click(
      screen.getByRole("checkbox", { name: texts.viewsAsTables }),
    );
    expect(
      screen.getByRole("checkbox", { name: texts.viewsAsTables }),
    ).toBeChecked();
    expect(options.getByText(line)).toBeInTheDocument();
  });

  // "Line follows the interface language" and "Help text says where large objects go"
  test.each([
    ["de", de],
    ["fr", fr],
    ["it", it],
    ["en", en],
  ])("line and help text in %s", async (language, messages) => {
    await i18n.changeLanguage(language);
    const { archiveMetadata } = messages;
    stubRoutes(agent);
    renderAt({ pathname: METADATA, state: connection });
    send({ state: "ready", archiveId: "a1" });
    const options = await screen.findByRole("region", {
      name: archiveMetadata.options,
    });
    for (const label of [
      archiveMetadata.archiveDatabase,
      archiveMetadata.saveMetadataOnly,
    ]) {
      expect(button(label)).toBeInTheDocument();
      expect(options).toHaveTextContent(label);
    }
    expect(
      within(options).getByRole("checkbox", {
        name: archiveMetadata.storeLobsExternally,
      }),
    ).toHaveAccessibleDescription(archiveMetadata.lobFolderHint);
    fireEvent.click(
      within(options).getByRole("checkbox", {
        name: archiveMetadata.storeLobsExternally,
      }),
    );
    expect(options).toHaveTextContent(archiveMetadata.lobFolderNextToArchive);
    expect(options).toHaveTextContent(archiveMetadata.lobFolderMoveHint);
    expect(document.body).not.toHaveTextContent(/archiveMetadata\.|\{\{/);
  });

  test("Folder next to the archive file", async () => {
    const { requests } = await openPage();
    expectNoFolder();
    const before = requests.length;
    fireEvent.click(lobFolder());
    expectNextToArchive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(requests).toHaveLength(before);
  });

  test("Back to the folder next to the archive file", async () => {
    await openPage();
    fireEvent.click(lobFolder());
    await chooseFolder();
    click(texts.nextToArchive);
    expectNextToArchive();
    expect(button(texts.chooseOtherFolder)).toHaveFocus();
  });

  test("Chosen folder is shown with its path", async () => {
    const { requests } = await openPage();
    fireEvent.click(lobFolder());
    await chooseFolder();
    expect(requests.every(({ method }) => method === "GET")).toBe(true);
  });

  test("Unchecking forgets the chosen folder", async () => {
    await openPage();
    fireEvent.click(lobFolder());
    await chooseFolder();
    fireEvent.click(lobFolder());
    expectNoFolder();
    expect(screen.queryByRole("dialog")).toBeNull();
    // the chosen folder is forgotten
    fireEvent.click(lobFolder());
    expectNextToArchive();
  });

  test("Unchecking the folder keeps the actions enabled", async () => {
    await openPage();
    fillMandatory();
    fireEvent.click(lobFolder());
    await chooseFolder();
    fireEvent.click(lobFolder());
    expectNoFolder();
    ACTIONS.forEach((name) =>
      expect(button(name)).not.toHaveAttribute("aria-disabled"),
    );
  });

  test("Cancelled folder choice", async () => {
    await openPage();
    fireEvent.click(lobFolder());
    click(texts.chooseOtherFolder);
    await cancelChooser();
    expectNextToArchive();

    await chooseFolder();
    click(texts.changeFolder);
    await cancelChooser();
    expectFolder();
  });
});

describe("Target file", () => {
  // "Suggested file name"
  test.each(ACTIONS)("%s asks for the target file", async (name) => {
    const { requests } = await openPage();
    fillMandatory();
    click(name);
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByLabelText(en.fileChooser.name)).toHaveValue(
      "customers_db.siard",
    );
    expect(requests.every(({ method }) => method === "GET")).toBe(true);
  });

  // "Choosing a file starts the run"
  test.each([
    [texts.archiveDatabase, "full"],
    [texts.saveMetadataOnly, "metadata"],
  ])("%s starts a run", async (name, kind) => {
    const { requests, router } = await openPage({
      "POST /api/archive-runs": STARTED,
    });
    fillMandatory();
    enter(texts.archiver, "A. Archivist");
    fireEvent.click(
      screen.getByRole("checkbox", { name: texts.viewsAsTables }),
    );
    fireEvent.click(lobFolder());
    await chooseFolder();
    await chooseTarget(name);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/archive/run/r1"),
    );
    expect(router.state.location.state).toEqual(connection);
    expect(starts(requests)).toEqual([
      {
        previewId: "p1",
        kind,
        path: TARGET,
        metadata: {
          dataOwner: "City archive",
          dataOriginTimespan: "1998-2020",
          archiver: "A. Archivist",
        },
        storeLobsExternally: true,
        lobParentFolder: LOB_FOLDER,
        viewsAsTables: true,
      },
    ]);
  });

  test("the run's page opens also when its event arrives before the answer", async () => {
    // the event replaces this page by the message about the running run
    const { router } = await openPage({
      "POST /api/archive-runs": () => {
        reportRun();
        return STARTED;
      },
    });
    fillMandatory();
    await chooseTarget(texts.archiveDatabase);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/archive/run/r1"),
    );
    expect(router.state.location.state).toEqual(connection);
  });

  test("a folder next to the archive file is requested without a path", async () => {
    const { requests } = await openPage({ "POST /api/archive-runs": STARTED });
    fillMandatory();
    fireEvent.click(lobFolder());
    await chooseTarget(texts.archiveDatabase);
    await waitFor(() => expect(starts(requests)).toHaveLength(1));
    const [request] = starts(requests);
    expect(request).toMatchObject({
      storeLobsExternally: true,
      viewsAsTables: false,
    });
    expect(request).not.toHaveProperty("lobParentFolder");
  });

  test.each([
    [
      409,
      "target-open",
      "This file is open in SIARD Suite. Close it there first, or choose another file.",
    ],
    [409, "archive-run-running", en.archiveRun.start.running],
    [422, "target-not-writable", en.fileChooser.error.notWritable],
    [422, "lob-folder-not-writable", en.archiveRun.start.lobFolderNotWritable],
    [503, "busy", en.archiveRun.start.failed],
  ])("The agent refuses the start: %i %s", async (status, type, message) => {
    const { requests, router } = await openPage({
      "POST /api/archive-runs": [
        status,
        { status, type: `urn:siard-suite:${type}` },
      ],
    });
    fillMandatory();
    await chooseTarget(texts.archiveDatabase);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(METADATA);
    expect(field(texts.dataOwner)).toHaveValue("City archive");
    expect(field(texts.dataOriginTimespan)).toHaveValue("1998-2020");
    expect(starts(requests)).toHaveLength(1);
    expect(button(texts.archiveDatabase)).toBeEnabled();
    // the next try starts without the old message
    click(texts.archiveDatabase);
    await cancelChooser();
    expect(screen.queryByText(message)).toBeNull();
  });

  test("Preview closed before the start", async () => {
    await openPage({ "POST /api/archive-runs": [404, { status: 404 }] });
    fillMandatory();
    await chooseTarget(texts.archiveDatabase);
    const list = await screen.findByLabelText(texts.enteredValues);
    expect(list).toHaveTextContent("Data ownerCity archive");
    expect(screen.getByText(texts.previewClosed)).toBeInTheDocument();
  });

  test("Start without a session", async () => {
    await openPage({ "POST /api/archive-runs": [401, { status: 401 }] });
    fillMandatory();
    await chooseTarget(texts.archiveDatabase);
    expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
    expectNoEnteredValue();
  });

  test("Waiting for the answer", async () => {
    const { requests, router } = await openPage({
      "POST /api/archive-runs": STARTED,
    });
    fillMandatory();
    // holds the answer back until `release` is called
    const answerAtOnce = globalThis.fetch;
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    vi.stubGlobal("fetch", async (request: Request) => {
      const answer = await answerAtOnce(request);
      if (request.method === "POST") {
        await held;
      }
      return answer;
    });
    await chooseTarget(texts.archiveDatabase);
    await waitFor(() => expect(starts(requests)).toHaveLength(1));
    ACTIONS.forEach((name) => expect(button(name)).toBeDisabled());
    ACTIONS.forEach(click);
    expect(screen.queryByRole("dialog")).toBeNull();
    release();
    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/archive/run/r1"),
    );
    expect(starts(requests)).toHaveLength(1);
  });

  test("Database name with characters not allowed in file names", async () => {
    await openPage({
      "GET /api/archives/a1": [200, { ...archive, dbName: "sales/2020:eu" }],
    });
    fillMandatory();
    click(texts.archiveDatabase);
    expect(await screen.findByLabelText(en.fileChooser.name)).toHaveValue(
      "sales_2020_eu.siard",
    );
  });

  test("Cancelled file choice", async () => {
    await openPage();
    fillMandatory();
    click(texts.archiveDatabase);
    await cancelChooser();
    expect(field(texts.dataOwner)).toHaveValue("City archive");
  });

  // "Folder chooser without a session" and "Target chooser without a session"
  test.each([texts.chooseOtherFolder, texts.archiveDatabase])(
    "%s without a session",
    async (name) => {
      await openPage({
        "GET /api/files/places": [401, { status: 401 }],
        "GET /api/files": [401, { status: 401 }],
      });
      fillMandatory();
      if (name === texts.chooseOtherFolder) {
        fireEvent.click(lobFolder());
      }
      click(name);
      const dialog = within(await screen.findByRole("dialog"));
      expect(await dialog.findByText(en.session.missing)).toBeInTheDocument();
      expect(dialog.queryByText("Large Objects")).toBeNull();
      expect(
        dialog.getByRole("button", {
          name:
            name === texts.archiveDatabase
              ? en.button.save
              : en.fileChooser.chooseFolder,
        }),
      ).toBeDisabled();
    },
  );
});

// Requirement "Confirm replacing the folder for large objects"
describe("Existing folder for large objects", () => {
  const FOLDER = "/data/customers_db_lobs";

  /** Starts a run that is refused because of the folder; `replaced` answers the request that may replace it. */
  async function startWithExistingFolder(replaced: Answer = STARTED) {
    const page = await openPage({
      "POST /api/archive-runs": ({ body }) =>
        (JSON.parse(body) as { replaceLobFolder?: boolean }).replaceLobFolder
          ? replaced
          : [
              409,
              {
                status: 409,
                type: "urn:siard-suite:lob-folder-exists",
                detail: FOLDER,
              },
            ],
    });
    fillMandatory();
    fireEvent.click(lobFolder());
    await chooseTarget(texts.archiveDatabase);
    const dialog = await screen.findByRole("dialog", {
      name: en.archiveRun.replace.title,
    });
    expect(dialog).toHaveTextContent(
      `${FOLDER} already exists. When the archiving is done, this folder and everything in it will be deleted and replaced.`,
    );
    return { ...page, dialog: within(dialog) };
  }

  test("Replace the folder", async () => {
    const { requests, router, dialog } = await startWithExistingFolder();
    fireEvent.click(
      dialog.getByRole("button", { name: en.archiveRun.replace.confirm }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/archive/run/r1"),
    );
    const [first, second] = starts(requests);
    expect(starts(requests)).toHaveLength(2);
    expect(first).not.toHaveProperty("replaceLobFolder");
    expect(second).toEqual({ ...first, replaceLobFolder: true });
  });

  test("Keep the folder", async () => {
    const { requests, router, dialog } = await startWithExistingFolder();
    fireEvent.click(dialog.getByRole("button", { name: en.button.cancel }));
    await chooserClosed();
    expect(starts(requests)).toHaveLength(1);
    expect(router.state.location.pathname).toBe(METADATA);
    expect(field(texts.dataOwner)).toHaveValue("City archive");
    expectNextToArchive();
  });

  test("Saving only the metadata asks nothing", async () => {
    // the agent never refuses a metadata run because of the folder (ArchiveRunLobFolderTest)
    const { router } = await openPage({ "POST /api/archive-runs": STARTED });
    fillMandatory();
    fireEvent.click(lobFolder());
    await chooseTarget(texts.saveMetadataOnly);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/archive/run/r1"),
    );
    expect(screen.queryByText(en.archiveRun.replace.title)).toBeNull();
  });

  test("Replace after the session was lost", async () => {
    const { dialog } = await startWithExistingFolder([401, { status: 401 }]);
    fireEvent.click(
      dialog.getByRole("button", { name: en.archiveRun.replace.confirm }),
    );
    expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(FOLDER);
    expectNoEnteredValue();
  });
});

describe("Entered values", () => {
  // also "Entered values are not sent"
  test("Back and forward again", async () => {
    const { requests } = await openPage();
    fillMandatory();
    enter(texts.description, "Customers");
    enter(texts.archiver, "A. Archivist");
    enter(texts.archiverContact, "archive@example.org");
    fireEvent.click(
      screen.getByRole("checkbox", { name: texts.viewsAsTables }),
    );
    fireEvent.click(lobFolder());
    await chooseFolder();

    click(en.archiveWizard.back);
    send({ state: "ready", archiveId: "a1" });
    fireEvent.click(
      await screen.findByRole("button", { name: en.button.next }),
    );
    send({ state: "ready", archiveId: "a1" });

    await screen.findByRole("heading", { name: texts.database });
    expect(field(texts.dataOwner)).toHaveValue("City archive");
    expectFolder();
    expect(
      screen.getByRole("checkbox", { name: texts.viewsAsTables }),
    ).toBeChecked();
    expect(requests.every(({ method }) => method === "GET")).toBe(true);
    const sent = requests.map(({ url, body }) => url.href + body).join();
    for (const value of [
      "City",
      "1998",
      "Customers",
      "Archivist",
      "archive@",
      "archive%40",
    ]) {
      expect(sent).not.toContain(value);
    }
  });

  test("Browser back and forward", async () => {
    const { router } = await openPage();
    enter(texts.dataOwner, "City archive");
    await act(() => router.navigate("/archive/preview/p1"));
    await act(() => router.navigate(-1));
    send({ state: "ready", archiveId: "a1" });
    await screen.findByRole("heading", { name: texts.database });
    expect(field(texts.dataOwner)).toHaveValue("City archive");
    await act(() => router.navigate(1));
    await act(() => router.navigate(-1));
    send({ state: "ready", archiveId: "a1" });
    await screen.findByRole("heading", { name: texts.database });
    expect(field(texts.dataOwner)).toHaveValue("City archive");
  });

  test("A new preview starts fresh", async () => {
    const { router } = await openPage({ "GET /api/archives/a2": OK });
    enter(texts.dataOwner, "City archive");
    await act(() => router.navigate("/archive/connection?dbms=postgresql"));
    await act(() => router.navigate("/archive/metadata/p2"));
    act(() =>
      FakeEventSource.find("/api/database-previews/p2/events")!.emit("state", {
        state: "ready",
        archiveId: "a2",
      }),
    );
    await screen.findByRole("heading", { name: texts.database });
    expect(field(texts.dataOwner)).toHaveValue("");
  });

  test("Nothing in browser storage", async () => {
    await openPage();
    fillMandatory();
    enter(texts.description, "Customers");
    enter(texts.archiver, "A. Archivist");
    enter(texts.archiverContact, "archive@example.org");
    fireEvent.click(lobFolder());
    await chooseFolder();
    const stored = [localStorage, sessionStorage]
      .flatMap((storage) =>
        Array.from({ length: storage.length }, (_, index) => {
          const key = storage.key(index)!;
          return `${key}=${storage.getItem(key)}`;
        }),
      )
      .join();
    for (const value of [
      "City archive",
      "1998-2020",
      "Customers",
      "Archivist",
      "archive@",
      LOB_FOLDER,
    ]) {
      expect(stored).not.toContain(value);
    }
  });

  test("the preview's Back still fills in the connection form after a visit here", async () => {
    await openPage();
    click(en.archiveWizard.back);
    send({ state: "ready", archiveId: "a1" });
    await screen.findByRole("button", { name: en.button.next });
    click(en.archiveWizard.back);
    expect(await screen.findByLabelText(/^Host/)).toHaveValue(values.host);
  });
});

describe("Preview lifetime", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test("Connection open on the metadata page", async () => {
    const requests = stubRoutes(agent);
    renderAt({ pathname: "/archive/preview/p1", state: connection });
    send({ state: "ready", archiveId: "a1" });
    fireEvent.click(
      await screen.findByRole("button", { name: en.button.next }),
    );
    send({ state: "ready", archiveId: "a1" });
    await screen.findByRole("heading", { name: texts.database });
    expect(requests.some(({ method }) => method === "DELETE")).toBe(false);
  });

  test("Closed after the idle timeout", async () => {
    const { requests, answer } = await openPage();
    enter(texts.dataOwner, "City archive");
    await act(async () => {});
    vi.useFakeTimers();
    const before = requests.length;
    await act(() => vi.advanceTimersByTimeAsync(31 * 60 * 1000));
    expect(requests).toHaveLength(before);
    vi.useRealTimers();

    answer([404, { status: 404 }]);
    focusWindow();
    const list = await screen.findByLabelText(texts.enteredValues);
    expect(list).toHaveTextContent("Data ownerCity archive");
  });

  // also "Closed preview without a session"
  test("Session lost while filling in the form", async () => {
    const { answer } = await openPage();
    enter(texts.dataOwner, "City archive");
    answer([401, { status: 401 }]);
    focusWindow();
    expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
    expect(screen.queryByText("City archive")).toBeNull();
    expect(screen.queryByDisplayValue("City archive")).toBeNull();
    expect(screen.queryByLabelText(texts.enteredValues)).toBeNull();
  });
});

describe("Closed preview", () => {
  // also "Back from a closed preview"
  test("Preview closed by another window", async () => {
    const { requests, answer, router } = await openPage();
    enter(texts.dataOwner, "City archive");
    enter(texts.archiver, "A");
    enter(texts.archiver, "");
    fireEvent.click(
      screen.getByRole("checkbox", { name: texts.viewsAsTables }),
    );
    fireEvent.click(lobFolder());
    await chooseFolder();
    answer([404, { status: 404 }]);
    focusWindow();

    const list = await screen.findByLabelText(texts.enteredValues);
    expect(screen.getByText(texts.previewClosed)).toBeInTheDocument();
    expect(
      within(list)
        .getAllByRole("term")
        .map((term) => [term.textContent, term.nextSibling?.textContent]),
    ).toEqual([
      [texts.dataOwner, "City archive"],
      [texts.lobFolder, LOB_FOLDER],
      [texts.viewsAsTables, texts.selected],
    ]);
    ACTIONS.forEach((name) =>
      expect(screen.queryByRole("button", { name })).toBeNull(),
    );
    const before = archiveRequests(requests).length;
    focusWindow();
    await act(async () => {});
    expect(archiveRequests(requests)).toHaveLength(before);

    click(en.archiveWizard.back);
    expect(await screen.findByLabelText(/^Host/)).toHaveValue(values.host);
    expect(screen.getByLabelText(/^Port/)).toHaveValue(values.port);
    expect(screen.getByLabelText(/^Database \*/)).toHaveValue(values.dbName);
    expect(screen.getByLabelText(/^User/)).toHaveValue(values.user);
    expect(screen.getByLabelText(/^Password/)).toHaveValue("");
    expect(router.state.location.pathname).toBe("/archive/connection");
  });

  test("Folder next to the archive file is listed", async () => {
    const { answer } = await openPage();
    fireEvent.click(lobFolder());
    answer([404, { status: 404 }]);
    focusWindow();
    const list = await screen.findByLabelText(texts.enteredValues);
    expect(within(list).getByRole("term")).toHaveTextContent(texts.lobFolder);
    expect(list).toHaveTextContent("Next to the archive file");
  });

  test("Nothing entered", async () => {
    const { answer } = await openPage();
    answer([404, { status: 404 }]);
    focusWindow();
    expect(
      await screen.findByText(en.databasePreview.gone),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(texts.enteredValues)).toBeNull();
  });
});
