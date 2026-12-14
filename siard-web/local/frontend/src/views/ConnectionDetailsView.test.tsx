import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import en from "@siard-web/shared/i18n/en.json";
import { renderAt } from "../test/render";
import { FakeEventSource } from "../test/setup";

// Spec requirement "Connection details page"

const serverFields = [
  { key: "host", type: "text", required: true },
  { key: "port", type: "text", required: true },
  { key: "dbName", type: "text", required: true },
  { key: "user", type: "text", required: true },
  { key: "password", type: "password", required: true },
  { key: "options", type: "text", required: false },
];

const catalogEntry = (id: string, name: string, port: string) => ({
  id,
  name,
  kind: "server",
  fields: serverFields,
  examples: {
    host: `${id}.exampleHost`,
    port,
    dbName: "exampleDb",
  },
});

const catalog = [
  catalogEntry("postgresql", "PostgreSQL", "5432"),
  catalogEntry("mysql", "MySQL", "3306"),
  catalogEntry("sqlserver", "Microsoft SQL Server", "1433"),
  catalogEntry("oracle", "Oracle", "1521"),
  catalogEntry("db2", "DB/2", "50000"),
];

const archiveA = {
  id: 7,
  name: "Archive A",
  dbmsId: "postgresql",
  host: "db.example.org",
  port: "15432",
  dbName: "archive",
  user: "archivist",
  options: "",
  file: null,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

type Handler = { status?: number; body?: unknown };
type Routes = Record<string, Handler | (() => Handler | Promise<Handler>)>;

function respondApi(routes: Routes) {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request =
        input instanceof Request ? input : new Request(String(input), init);
      const path = new URL(request.url).pathname;
      const handler = routes[`${request.method} ${path}`];
      const resolved =
        typeof handler === "function" ? await handler() : (handler ?? {});
      const status = resolved.status ?? (handler ? 200 : 404);
      const body = resolved.body ?? { title: "Not Found" };
      return new Response(JSON.stringify(body), {
        status,
        headers: {
          "Content-Type":
            status < 300 ? "application/json" : "application/problem+json",
        },
      });
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const okApi = {
  "GET /api/dbms": { body: catalog },
  "GET /api/connections": { body: [archiveA] },
  "POST /api/database-previews": { status: 202, body: { previewId: "p1" } },
  "DELETE /api/database-previews/p1": { body: {} },
};

function fill(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function callsTo(
  fetchMock: ReturnType<typeof vi.fn>,
  method: string,
  path: string,
) {
  return fetchMock.mock.calls.filter(([input]) => {
    const request =
      input instanceof Request ? input : new Request(String(input));
    return request.method === method && new URL(request.url).pathname === path;
  });
}

function postCalls(fetchMock: ReturnType<typeof vi.fn>) {
  return callsTo(fetchMock, "POST", "/api/connections");
}

function putCalls(fetchMock: ReturnType<typeof vi.fn>) {
  return callsTo(fetchMock, "PUT", "/api/connections/7");
}

function previewCalls(fetchMock: ReturnType<typeof vi.fn>) {
  return callsTo(fetchMock, "POST", "/api/database-previews");
}

/** The preview step's loading page, reached after Connect. */
async function expectPreviewPage() {
  expect(
    await screen.findByText(en.databasePreview.loading),
  ).toBeInTheDocument();
}

function clickSave() {
  fireEvent.click(
    within(screen.getByTestId("wizard-actions")).getByRole("button", {
      name: en.connections.connect,
    }),
  );
}

test.each([
  ["postgresql", "PostgreSQL", "5432"],
  ["mysql", "MySQL", "3306"],
  ["sqlserver", "Microsoft SQL Server", "1433"],
  ["oracle", "Oracle", "1521"],
  ["db2", "DB/2", "50000"],
])(
  "new %s form defaults to localhost and the DBMS port as editable values",
  async (id, dbmsName, port) => {
    respondApi(okApi);

    renderAt(`/archive/connection?dbms=${id}`);

    const host = await screen.findByLabelText(/^Host/);
    expect(host).toHaveValue("localhost");
    expect(host).toBeEnabled();
    const portInput = screen.getByLabelText(/^Port/);
    expect(portInput).toHaveValue(port);
    expect(portInput).toBeEnabled();
    expect(screen.getByLabelText(/^Database \*/)).toHaveValue("");
    expect(screen.getByLabelText(/^User/)).toHaveValue("");
    expect(screen.getByLabelText(/^Password/)).toHaveValue("");
    expect(screen.getByLabelText(/^Password/)).toHaveAttribute(
      "type",
      "password",
    );
    expect(screen.getByLabelText(/^Options/)).toHaveValue("");
    expect(screen.getByLabelText(/^Connection name/)).toHaveValue("");
    expect(
      screen.getByRole("heading", { name: new RegExp(dbmsName) }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/database system/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  },
);

test("user edits to the defaults are not replaced when other fields change", async () => {
  respondApi(okApi);

  renderAt("/archive/connection?dbms=postgresql");
  const host = await screen.findByLabelText(/^Host/);

  fill(/^Host/, "db.example.org");
  fill(/^Port/, "15432");
  fill(/^Database \*/, "archive");

  expect(host).toHaveValue("db.example.org");
  expect(screen.getByLabelText(/^Port/)).toHaveValue("15432");
});

test("a horizontal divider separates the details from the optional name", async () => {
  respondApi(okApi);
  renderAt("/archive/connection?dbms=postgresql");
  const name = await screen.findByLabelText(/^Connection name/);
  const divider = screen.getByRole("separator");
  expect(
    screen.getByLabelText(/^Options/).compareDocumentPosition(divider),
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(divider.compareDocumentPosition(name)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
  expect(
    within(name.closest("form")!).queryByRole("group"),
  ).not.toBeInTheDocument();
});

test("the optional connection name is the last input", async () => {
  respondApi(okApi);

  renderAt("/archive/connection?dbms=postgresql");
  const name = await screen.findByLabelText(/^Connection name/);
  const options = screen.getByLabelText(/^Options/);

  expect(options.compareDocumentPosition(name)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
});

test("saved connection is prefilled with an empty password and fixed DBMS", async () => {
  respondApi(okApi);

  renderAt("/archive/connection?connection=7");

  expect(await screen.findByLabelText(/^Host/)).toHaveValue("db.example.org");
  expect(screen.getByLabelText(/^Port/)).toHaveValue("15432");
  expect(screen.getByLabelText(/^Database \*/)).toHaveValue("archive");
  expect(screen.getByLabelText(/^User/)).toHaveValue("archivist");
  expect(screen.getByLabelText(/^Options/)).toHaveValue("");
  expect(screen.getByLabelText(/^Password/)).toHaveValue("");
  expect(screen.queryByLabelText(/database system/i)).not.toBeInTheDocument();
  expect(
    screen.getByRole("heading", { name: /PostgreSQL/ }),
  ).toBeInTheDocument();
  expect(screen.getByLabelText(/^Connection name/)).toHaveValue("Archive A");
});

test("eye button reveals and masks the password without submitting", async () => {
  const fetchMock = respondApi(okApi);
  renderAt("/archive/connection?dbms=postgresql");
  const password = await screen.findByLabelText(/^Password/);
  fill(/^Password/, "test-secret");
  expect(password).toHaveAttribute("type", "password");
  fireEvent.click(
    screen.getByRole("button", { name: en.connections.showPassword }),
  );
  expect(password).toHaveAttribute("type", "text");
  expect(password).toHaveValue("test-secret");
  fireEvent.click(
    screen.getByRole("button", { name: en.connections.hidePassword }),
  );
  expect(password).toHaveAttribute("type", "password");
  expect(password).toHaveValue("test-secret");
  expect(postCalls(fetchMock)).toHaveLength(0);
});

test("validation blocks submit with inline messages and no request", async () => {
  const fetchMock = respondApi(okApi);

  renderAt("/archive/connection?dbms=postgresql");
  await screen.findByLabelText(/^Host/);

  fireEvent.click(
    within(screen.getByTestId("wizard-actions")).getByRole("button", {
      name: en.connections.connect,
    }),
  );

  expect(await screen.findAllByText(en.connections.required)).not.toHaveLength(
    0,
  );
  expect(postCalls(fetchMock)).toHaveLength(0);

  fill(/^Host/, "db.example.org");
  fill(/^Port/, "abc");
  fill(/^Database \*/, "archive");
  fill(/^User/, "archivist");
  fill(/^Connection name/, "Archive B");
  fireEvent.click(
    within(screen.getByTestId("wizard-actions")).getByRole("button", {
      name: en.connections.connect,
    }),
  );

  expect(
    await screen.findByText(en.connections.invalidPort),
  ).toBeInTheDocument();
  expect(postCalls(fetchMock)).toHaveLength(0);
  expect(previewCalls(fetchMock)).toHaveLength(0);
});
// the desktop requires the password too; without it the database answers with a misleading error
test("connect without a password asks for it and sends nothing", async () => {
  const fetchMock = respondApi(okApi);

  renderAt("/archive/connection?dbms=postgresql");
  await screen.findByLabelText(/^Host/);
  fill(/^Host/, "db.example.org");
  fill(/^Database \*/, "archive");
  fill(/^User/, "archivist");
  fill(/^Connection name/, "Archive B");
  fireEvent.click(
    within(screen.getByTestId("wizard-actions")).getByRole("button", {
      name: en.connections.connect,
    }),
  );

  expect(await screen.findByLabelText(/^Password/)).toHaveAccessibleDescription(
    en.connections.required,
  );
  expect(screen.getAllByText(en.connections.required)).toHaveLength(1);
  expect(postCalls(fetchMock)).toHaveLength(0);
  expect(previewCalls(fetchMock)).toHaveLength(0);
});

// Spec scenario "Details step action bar" (local-web-archive-wizard)
test("the details action bar shows Back, Cancel and Connect and no Next", async () => {
  respondApi(okApi);
  renderAt("/archive/connection?dbms=postgresql");
  await screen.findByLabelText(/^Host/);

  const actions = screen.getByTestId("wizard-actions");
  await within(actions).findByRole("button", { name: en.connections.connect });
  expect(
    within(actions)
      .getAllByRole("button")
      .map((button) => button.textContent),
  ).toEqual([
    en.archiveWizard.back,
    en.archiveWizard.cancel,
    en.connections.connect,
  ]);
  expect(
    screen.queryByRole("button", { name: /next/i }),
  ).not.toBeInTheDocument();
});

// Spec scenarios "Save and connect", "Password only in the preview request" and "Refined form
// preserves credential protection"
test("connect saves the fields without the password and opens the preview", async () => {
  const fetchMock = respondApi({
    ...okApi,
    "POST /api/connections": { status: 201, body: archiveA },
  });

  renderAt("/archive/connection?dbms=postgresql");
  await screen.findByLabelText(/^Host/);

  fill(/^Connection name/, "Archive B");
  fill(/^Host/, "db.example.org");
  fill(/^Port/, "5432");
  fill(/^Database \*/, "archive");
  fill(/^User/, "archivist");
  fill(/^Options/, "ssl=true");
  fill(/^Password/, "s3cret!");
  fireEvent.click(
    await within(screen.getByTestId("wizard-actions")).findByRole("button", {
      name: en.connections.connect,
    }),
  );

  await waitFor(() => expect(postCalls(fetchMock)).toHaveLength(1));
  const request = postCalls(fetchMock)[0][0] as Request;
  const body = await request.clone().json();
  expect(body).toEqual({
    name: "Archive B",
    dbmsId: "postgresql",
    host: "db.example.org",
    port: "5432",
    dbName: "archive",
    user: "archivist",
    options: "ssl=true",
  });
  expect(JSON.stringify(body)).not.toContain("s3cret");
  expect(body).not.toHaveProperty("password");

  await expectPreviewPage();
  expect(previewCalls(fetchMock)).toHaveLength(1);
  const previewBody = await (previewCalls(fetchMock)[0][0] as Request)
    .clone()
    .json();
  expect(previewBody).toEqual({
    dbmsId: "postgresql",
    host: "db.example.org",
    port: "5432",
    dbName: "archive",
    user: "archivist",
    options: "ssl=true",
    password: "s3cret!",
  });
  // the save and the preview start are the only requests with a body
  const writes = fetchMock.mock.calls.filter(([input, init]) => {
    const request =
      input instanceof Request ? input : new Request(String(input), init);
    return request.method !== "GET";
  });
  expect(writes).toHaveLength(2);
  expect(
    FakeEventSource.find("/api/database-previews/p1/events"),
  ).toBeDefined();
});

// Spec scenario "Connect without name does not save"
test("connect without a name does not save and opens the preview", async () => {
  const fetchMock = respondApi(okApi);

  renderAt("/archive/connection?dbms=postgresql");
  await screen.findByLabelText(/^Host/);
  fill(/^Password/, "s3cret");

  fill(/^Host/, "db.example.org");
  fill(/^Port/, "5432");
  fill(/^Database \*/, "archive");
  fill(/^User/, "archivist");
  fireEvent.click(
    within(screen.getByTestId("wizard-actions")).getByRole("button", {
      name: en.connections.connect,
    }),
  );

  await expectPreviewPage();
  expect(postCalls(fetchMock)).toHaveLength(0);
  expect(previewCalls(fetchMock)).toHaveLength(1);
});

test("Connect is disabled while pending and gone on the preview step", async () => {
  let finish!: (handler: Handler) => void;
  const pending = new Promise<Handler>((resolve) => {
    finish = resolve;
  });
  const fetchMock = respondApi({
    ...okApi,
    "PUT /api/connections/7": () => pending,
  });
  renderAt("/archive/connection?connection=7");
  await screen.findByLabelText(/^Host/);
  fill(/^Password/, "s3cret");
  const save = within(screen.getByTestId("wizard-actions")).getByRole(
    "button",
    { name: en.connections.connect },
  );
  expect(
    screen.queryByRole("button", { name: /next/i }),
  ).not.toBeInTheDocument();
  fireEvent.click(save);
  await waitFor(() => expect(save).toBeDisabled());
  fireEvent.click(save);
  expect(putCalls(fetchMock)).toHaveLength(1);
  finish({ status: 200, body: archiveA });
  await expectPreviewPage();
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: en.connections.connect }),
    ).not.toBeInTheDocument(),
  );
});

test("the form submit path still validates and saves without the visible button", async () => {
  const fetchMock = respondApi({
    ...okApi,
    "PUT /api/connections/7": { body: archiveA },
  });
  renderAt("/archive/connection?connection=7");
  const host = await screen.findByLabelText(/^Host/);
  fill(/^Password/, "s3cret");
  const form = host.closest("form")!;
  expect(
    within(form).getByRole("button", { name: en.connections.showPassword }),
  ).toHaveAttribute("type", "button");
  expect(form.querySelector('button[type="submit"]')).toBeInTheDocument();
  fireEvent.submit(form);
  await expectPreviewPage();
  expect(putCalls(fetchMock)).toHaveLength(1);
  expect(postCalls(fetchMock)).toHaveLength(0);
  expect(previewCalls(fetchMock)).toHaveLength(1);
});

test("saving an opened saved connection updates it instead of creating a copy", async () => {
  const fetchMock = respondApi({
    ...okApi,
    "PUT /api/connections/7": {
      body: { ...archiveA, name: "Archive Renamed" },
    },
  });
  renderAt("/archive/connection?connection=7");
  await screen.findByLabelText(/^Host/);
  fill(/^Password/, "s3cret");

  fill(/^Connection name/, "Archive Renamed");
  clickSave();

  await expectPreviewPage();
  expect(postCalls(fetchMock)).toHaveLength(0);
  expect(putCalls(fetchMock)).toHaveLength(1);
  const body = await (putCalls(fetchMock)[0][0] as Request).clone().json();
  expect(body).toMatchObject({ name: "Archive Renamed", port: "15432" });
  expect(body).not.toHaveProperty("password");
});

test("clearing the name of a saved connection asks for a name instead of dropping the edits", async () => {
  const fetchMock = respondApi(okApi);
  renderAt("/archive/connection?connection=7");
  await screen.findByLabelText(/^Host/);
  fill(/^Password/, "s3cret");

  fill(/^Port/, "5433");
  fill(/^Connection name/, "");
  clickSave();

  expect(
    await screen.findByText(en.connections.nameRequired),
  ).toBeInTheDocument();
  expect(putCalls(fetchMock)).toHaveLength(0);
  expect(screen.getByLabelText(/^Port/)).toHaveValue("5433");
  expect(
    screen.queryByRole("heading", { name: en.archive.title }),
  ).not.toBeInTheDocument();
});

test("a saved connection opened from a cached list is prefilled with fresh data", async () => {
  let listCalls = 0;
  respondApi({
    ...okApi,
    "GET /api/connections": () => {
      listCalls += 1;
      return {
        body: [{ ...archiveA, port: listCalls === 1 ? "15432" : "25432" }],
      };
    },
  });
  renderAt("/archive");
  fireEvent.click(await screen.findByRole("button", { name: /^Archive A/ }));

  const port = await screen.findByLabelText(/^Port/);
  expect(port).toHaveValue("25432");
});

test("a taken name is shown on the name field and cleared on the next submit", async () => {
  let conflict = true;
  const fetchMock = respondApi({
    ...okApi,
    "POST /api/connections": () =>
      conflict
        ? { status: 409, body: { title: "Conflict" } }
        : { status: 201, body: archiveA },
  });
  renderAt("/archive/connection?dbms=postgresql");
  await screen.findByLabelText(/^Host/);
  fill(/^Password/, "s3cret");
  fill(/^Database \*/, "archive");
  fill(/^User/, "archivist");
  fill(/^Connection name/, "Archive A");

  clickSave();

  expect(
    await screen.findByText(en.connections.duplicateName),
  ).toBeInTheDocument();
  expect(screen.getByLabelText(/^Connection name/)).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(screen.queryByText(en.connections.saveError)).not.toBeInTheDocument();
  expect(previewCalls(fetchMock)).toHaveLength(0);

  conflict = false;
  fill(/^Connection name/, "Archive B");
  clickSave();
  await expectPreviewPage();
});

test("a failed save shows the generic error until the next submit", async () => {
  let fail = true;
  respondApi({
    ...okApi,
    "POST /api/connections": () =>
      fail
        ? { status: 500, body: { title: "Error" } }
        : { status: 201, body: archiveA },
  });
  renderAt("/archive/connection?dbms=postgresql");
  await screen.findByLabelText(/^Host/);
  fill(/^Password/, "s3cret");
  fill(/^Database \*/, "archive");
  fill(/^User/, "archivist");
  fill(/^Connection name/, "Archive B");

  clickSave();
  expect(await screen.findByText(en.connections.saveError)).toBeInTheDocument();

  fail = false;
  clickSave();
  await expectPreviewPage();
});

test.each(["0", "65536", "123456789012345678901234567890"])(
  "port %s outside 1..65535 is rejected",
  async (port) => {
    const fetchMock = respondApi(okApi);
    renderAt("/archive/connection?dbms=postgresql");
    await screen.findByLabelText(/^Host/);
    fill(/^Port/, port);
    fill(/^Database \*/, "archive");
    fill(/^User/, "archivist");
    fill(/^Connection name/, "Archive B");

    clickSave();

    expect(
      await screen.findByText(en.connections.invalidPort),
    ).toBeInTheDocument();
    expect(postCalls(fetchMock)).toHaveLength(0);
  },
);

test("dismissing Cancel leaves real form values intact", async () => {
  respondApi(okApi);
  renderAt("/archive/connection?dbms=postgresql");
  await screen.findByLabelText(/^Host/);
  fill(/^Host/, "edited.example.org");
  fill(/^Connection name/, "Unsaved name");
  fireEvent.click(
    screen.getByRole("button", { name: en.archiveWizard.cancel }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: en.archiveWizard.cancelStay }),
  );
  expect(screen.getByLabelText(/^Host/)).toHaveValue("edited.example.org");
  expect(screen.getByLabelText(/^Connection name/)).toHaveValue("Unsaved name");
});

test("unknown dbms and connection identifiers show an error with a way back", async () => {
  respondApi(okApi);

  const { unmount } = renderAt("/archive/connection?dbms=unknown");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    en.connections.unknown,
  );
  expect(
    screen.getByRole("link", { name: en.connections.backToArchive }),
  ).toHaveAttribute("href", "/archive");
  unmount();

  renderAt("/archive/connection?connection=999");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    en.connections.unknown,
  );
});

test("missing parameters show the unknown-identifier error", async () => {
  respondApi(okApi);

  renderAt("/archive/connection");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    en.connections.unknown,
  );
});

test("catalog API failure shows a localized error", async () => {
  respondApi({
    "GET /api/dbms": { status: 500, body: { title: "Error" } },
    "GET /api/connections": { body: [archiveA] },
  });

  renderAt("/archive/connection?dbms=postgresql");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    en.connections.loadError,
  );
});

test.each(["?connection=7", "?dbms=postgresql"])(
  "missing session on %s shows the session message instead of the form",
  async (query) => {
    const unauthorized = { status: 401, body: { title: "Unauthorized" } };
    const fetchMock = respondApi({
      "GET /api/dbms": unauthorized,
      "GET /api/connections": unauthorized,
    });

    renderAt(`/archive/connection${query}`);

    expect(
      (await screen.findAllByText(en.session.missing)).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByLabelText(/^Host/)).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue(archiveA.host)).not.toBeInTheDocument();
    expect(postCalls(fetchMock)).toHaveLength(0);
    expect(putCalls(fetchMock)).toHaveLength(0);
  },
);

// Spec requirement "JDBC URL kept in sync with the connection inputs"

const jdbcUrlInput = () => screen.getByLabelText(/^JDBC URL/);

test.each([
  ["postgresql", "jdbc:postgresql://db.example.org:15432/archive"],
  ["mysql", "jdbc:mysql://db.example.org:15432/archive"],
  ["sqlserver", "jdbc:sqlserver://db.example.org:15432;databaseName=archive"],
  ["oracle", "jdbc:oracle:thin:@db.example.org:15432/archive"],
  ["db2", "jdbc:db2://db.example.org:15432/archive"],
])("%s form derives the JDBC URL from the inputs", async (id, url) => {
  respondApi(okApi);

  renderAt(`/archive/connection?dbms=${id}`);
  await screen.findByLabelText(/^Host/);
  fill(/^Host/, "db.example.org");
  fill(/^Port/, "15432");
  fill(/^Database \*/, "archive");

  expect(jdbcUrlInput()).toHaveValue(url);
});

test("a new form shows the URL of its defaults and follows input edits", async () => {
  respondApi(okApi);

  renderAt("/archive/connection?dbms=postgresql");
  await screen.findByLabelText(/^Host/);
  expect(jdbcUrlInput()).toHaveValue("jdbc:postgresql://localhost:5432/");

  fill(/^Database \*/, "archive");
  fill(/^Port/, "15432");
  fill(/^Options/, "ssl=true");

  expect(jdbcUrlInput()).toHaveValue(
    "jdbc:postgresql://localhost:15432/archive?ssl=true",
  );
});

test("editing the JDBC URL updates the connection inputs only", async () => {
  respondApi(okApi);

  renderAt("/archive/connection?dbms=postgresql");
  await screen.findByLabelText(/^Host/);
  fill(/^User/, "archivist");
  fill(/^Password/, "s3cret");
  fill(/^Connection name/, "Archive C");

  fill(/^JDBC URL/, "jdbc:postgresql://db.example.org:15432/archive?ssl=true");

  expect(screen.getByLabelText(/^Host/)).toHaveValue("db.example.org");
  expect(screen.getByLabelText(/^Port/)).toHaveValue("15432");
  expect(screen.getByLabelText(/^Database \*/)).toHaveValue("archive");
  expect(screen.getByLabelText(/^Options/)).toHaveValue("ssl=true");
  expect(screen.getByLabelText(/^User/)).toHaveValue("archivist");
  expect(screen.getByLabelText(/^Password/)).toHaveValue("s3cret");
  expect(screen.getByLabelText(/^Connection name/)).toHaveValue("Archive C");
  expect(screen.queryByText(en.connections.invalidJdbcUrl)).toBeNull();
});

test("a saved MS SQL connection shows its JDBC URL", async () => {
  respondApi({
    ...okApi,
    "GET /api/connections": {
      body: [
        {
          ...archiveA,
          dbmsId: "sqlserver",
          port: "1433",
          options: "encrypt=false",
        },
      ],
    },
  });

  renderAt("/archive/connection?connection=7");
  await screen.findByLabelText(/^Host/);

  expect(jdbcUrlInput()).toHaveValue(
    "jdbc:sqlserver://db.example.org:1433;databaseName=archive;encrypt=false",
  );
});

test.each([
  "jdbc:mysql://other:3306/x",
  "postgres://db",
  "jdbc:postgresql://db.example.org",
])(
  "invalid JDBC URL %s shows an error, blocks saving and is rebuilt on a field edit",
  async (url) => {
    const fetchMock = respondApi({
      ...okApi,
      "POST /api/connections": { status: 201, body: archiveA },
    });

    renderAt("/archive/connection?dbms=postgresql");
    await screen.findByLabelText(/^Host/);
    fill(/^Host/, "db.example.org");
    fill(/^Database \*/, "archive");
    fill(/^User/, "archivist");
    fill(/^Connection name/, "Archive C");

    fill(/^JDBC URL/, url);

    expect(screen.getByText(en.connections.invalidJdbcUrl)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Host/)).toHaveValue("db.example.org");

    clickSave();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(postCalls(fetchMock)).toHaveLength(0);
    expect(screen.getByLabelText(/^Host/)).toBeInTheDocument();

    fill(/^Port/, "15432");
    expect(jdbcUrlInput()).toHaveValue(
      "jdbc:postgresql://db.example.org:15432/archive",
    );
    expect(screen.queryByText(en.connections.invalidJdbcUrl)).toBeNull();
  },
);

test("the JDBC URL carries no credentials and is not saved", async () => {
  const fetchMock = respondApi({
    ...okApi,
    "POST /api/connections": { status: 201, body: archiveA },
  });

  renderAt("/archive/connection?dbms=postgresql");
  await screen.findByLabelText(/^Host/);
  fill(/^Database \*/, "archive");
  fill(/^User/, "archivist");
  fill(/^Password/, "s3cret");
  fill(/^Connection name/, "Archive C");

  const url = (jdbcUrlInput() as HTMLInputElement).value;
  expect(url).not.toContain("archivist");
  expect(url).not.toContain("s3cret");

  clickSave();
  await waitFor(() => expect(postCalls(fetchMock)).toHaveLength(1));
  const body = await (postCalls(fetchMock)[0][0] as Request).clone().json();
  expect(Object.keys(body).some((key) => /jdbc|url/i.test(key))).toBe(false);
  expect(JSON.stringify(body)).not.toContain("s3cret");
  expect(JSON.stringify(body)).not.toContain("jdbc:");
});

test("missing session renders no JDBC URL input", async () => {
  const unauthorized = { status: 401, body: { title: "Unauthorized" } };
  respondApi({
    "GET /api/dbms": unauthorized,
    "GET /api/connections": unauthorized,
  });

  renderAt("/archive/connection?connection=7");

  expect(
    (await screen.findAllByText(en.session.missing)).length,
  ).toBeGreaterThan(0);
  expect(screen.queryByLabelText(/^JDBC URL/)).not.toBeInTheDocument();
  expect(screen.queryByText(/jdbc:/)).not.toBeInTheDocument();
  expect(screen.queryByDisplayValue(/db\.example\.org|archive/)).toBeNull();
});

// Spec scenario "Values kept on return from the preview"
test("values are kept on return from the preview, without the password", async () => {
  const stored = {
    ...archiveA,
    id: 8,
    name: "Archive C",
    host: "db.example.org",
    port: "5432",
    dbName: "shop",
    user: "clerk",
  };
  const list = [archiveA];
  const fetchMock = respondApi({
    ...okApi,
    "GET /api/connections": () => ({ body: list }),
    "POST /api/connections": () => {
      list.push(stored);
      return { status: 201, body: stored };
    },
    "PUT /api/connections/8": { body: stored },
  });
  renderAt("/archive/connection?dbms=postgresql");
  await screen.findByLabelText(/^Host/);
  fill(/^Host/, "db.example.org");
  fill(/^Database \*/, "shop");
  fill(/^User/, "clerk");
  fill(/^Password/, "s3cret!");
  fill(/^Connection name/, "Archive C");
  clickSave();
  await expectPreviewPage();

  fireEvent.click(
    within(screen.getByTestId("wizard-actions")).getByRole("button", {
      name: en.archiveWizard.back,
    }),
  );

  await waitFor(() =>
    expect(screen.getByLabelText(/^Host/)).toHaveValue("db.example.org"),
  );
  expect(screen.getByLabelText(/^Database \*/)).toHaveValue("shop");
  expect(screen.getByLabelText(/^User/)).toHaveValue("clerk");
  expect(screen.getByLabelText(/^Connection name/)).toHaveValue("Archive C");
  expect(screen.getByLabelText(/^Password/)).toHaveValue("");
  expect(
    callsTo(fetchMock, "DELETE", "/api/database-previews/p1"),
  ).toHaveLength(1);

  // connecting again, with the password entered again, updates the profile saved before
  // instead of creating a copy
  fill(/^Password/, "s3cret!");
  clickSave();
  await expectPreviewPage();
  expect(postCalls(fetchMock)).toHaveLength(1);
  expect(callsTo(fetchMock, "PUT", "/api/connections/8")).toHaveLength(1);
});

// Spec scenario "Preview start fails"
test("a failed preview start shows an error and keeps the values", async () => {
  respondApi({
    ...okApi,
    "POST /api/database-previews": { status: 500, body: { title: "Error" } },
  });
  renderAt("/archive/connection?dbms=postgresql");
  await screen.findByLabelText(/^Host/);
  fill(/^Password/, "s3cret");
  fill(/^Host/, "db.example.org");
  fill(/^Database \*/, "shop");
  fill(/^User/, "clerk");

  clickSave();

  expect(
    await screen.findByText(en.connections.previewStartError),
  ).toBeInTheDocument();
  expect(screen.getByLabelText(/^Host/)).toHaveValue("db.example.org");
  expect(
    screen.queryByText(en.databasePreview.loading),
  ).not.toBeInTheDocument();
});
