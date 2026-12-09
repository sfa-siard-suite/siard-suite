import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, expect, test } from "vitest";
import { i18n } from "@siard-web/shared";
import en from "@siard-web/shared/i18n/en.json";
import { renderAt } from "../test/render";
import { type Routes, stubRoutes } from "../test/routes";
import { FakeEventSource } from "../test/setup";
import type { ConnectionFormState } from "./connectionFormState";

// Spec requirements "Loading page" and "Preview page" of local-web-database-preview

const PREVIEW = "/archive/preview/p1";
const formState: ConnectionFormState = {
  dbmsId: "postgresql",
  values: {
    host: "db.example.org",
    port: "5432",
    dbName: "shop",
    user: "clerk",
  },
  name: "Archive C",
};
const catalog = [
  {
    id: "postgresql",
    name: "PostgreSQL",
    kind: "server",
    fields: ["host", "port", "dbName", "user", "password", "options"].map(
      (key) => ({
        key,
        type: key === "password" ? "password" : "text",
        required: !["password", "options"].includes(key),
      }),
    ),
    examples: { port: "5432" },
  },
];
const routes: Routes = {
  "GET /api/dbms": [200, catalog],
  "GET /api/system/info": [200, { appVersion: "2.2", javaVersion: "21" }],
  "DELETE /api/database-previews/p1": [204],
  "GET /api/archives/a1": [
    200,
    { dbName: "shop", schemas: [{ index: 0, name: "public" }] },
  ],
  "GET /api/archives/a1/schemas/0": [
    200,
    {
      index: 0,
      name: "public",
      tables: [{ index: 0, name: "customer", rows: 0, columnCount: 2 }],
      views: [],
      types: [],
      routines: [],
    },
  ],
  "GET /api/archives/a1/schemas/0/tables/0": [
    200,
    {
      index: 0,
      name: "customer",
      description: null,
      rows: 0,
      columns: [
        { index: 0, name: "id", type: "INTEGER", nullable: false },
        { index: 1, name: "name", type: "VARCHAR(100)", nullable: true },
      ],
    },
  ],
};

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

function stream() {
  const source = FakeEventSource.find("/api/database-previews/p1/events");
  expect(source).toBeDefined();
  return source!;
}

function send(state: unknown) {
  act(() => stream().emit("state", state));
}

function actions() {
  return within(screen.getByTestId("wizard-actions"));
}

test("progress then preview", async () => {
  stubRoutes(routes);
  renderAt({ pathname: PREVIEW, state: formState });

  send({ state: "loading", percent: 40 });
  expect(
    screen.getByRole("progressbar", { name: en.databasePreview.progress }),
  ).toHaveAttribute("aria-valuenow", "40");

  send({ state: "ready", archiveId: "a1" });
  expect(await screen.findByText("Schemas (1)")).toBeInTheDocument();
  expect(screen.queryByRole("progressbar")).toBeNull();
});

test("failure message and back", async () => {
  stubRoutes(routes);
  renderAt({ pathname: PREVIEW, state: formState });

  send({ state: "failed", problem: "wrong-credentials" });
  expect(
    screen.getByText(en.databasePreview.problem["wrong-credentials"]),
  ).toBeInTheDocument();

  fireEvent.click(
    actions().getByRole("button", { name: en.archiveWizard.back }),
  );
  expect(await screen.findByLabelText(/^Host/)).toHaveValue("db.example.org");
  expect(screen.getByLabelText(/^Port/)).toHaveValue("5432");
  expect(screen.getByLabelText(/^Database \*/)).toHaveValue("shop");
  expect(screen.getByLabelText(/^User/)).toHaveValue("clerk");
  expect(screen.getByLabelText(/^Connection name/)).toHaveValue("Archive C");
  expect(screen.getByLabelText(/^Password/)).toHaveValue("");
});

test("back cancels the load", async () => {
  const requests = stubRoutes(routes);
  renderAt({ pathname: PREVIEW, state: formState });
  send({ state: "loading", percent: 10 });

  fireEvent.click(
    actions().getByRole("button", { name: en.archiveWizard.back }),
  );

  await screen.findByLabelText(/^Host/);
  expect(
    requests.filter(
      (request) =>
        request.method === "DELETE" &&
        request.url.pathname === "/api/database-previews/p1",
    ),
  ).toHaveLength(1);
});

test("loading page without a session", async () => {
  const requests = stubRoutes({
    ...routes,
    "GET /api/system/info": [401, { status: 401 }],
  });
  renderAt({ pathname: PREVIEW, state: formState });

  act(() => stream().refuse());

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(
    requests.every((request) => !request.url.search.includes("token")),
  ).toBe(true);
});

test("browse the structure", async () => {
  const requests = stubRoutes(routes);
  renderAt({ pathname: `${PREVIEW}/schemas/0/tables/0`, state: formState });

  send({ state: "ready", archiveId: "a1" });

  expect(
    await screen.findByRole("gridcell", { name: "VARCHAR(100)" }),
  ).toBeInTheDocument();
  expect(screen.queryByTestId("row-count")).toBeNull();
  expect(
    requests.some((request) => request.url.pathname.endsWith("/rows")),
  ).toBe(false);
});

// Spec scenarios "No way forward yet" and "Preview step action bar"
test("the preview step has Back and Cancel and no primary action", async () => {
  stubRoutes(routes);
  renderAt({ pathname: PREVIEW, state: formState });
  const labels = () =>
    actions()
      .getAllByRole("button")
      .map((button) => button.textContent);

  expect(labels()).toEqual([en.archiveWizard.back, en.archiveWizard.cancel]);
  send({ state: "ready", archiveId: "a1" });
  await screen.findByText("Schemas (1)");
  expect(labels()).toEqual([en.archiveWizard.back, en.archiveWizard.cancel]);
});

test("cancel closes the preview", async () => {
  const requests = stubRoutes(routes);
  renderAt({ pathname: PREVIEW, state: formState });
  send({ state: "ready", archiveId: "a1" });
  await screen.findByText("Schemas (1)");

  fireEvent.click(
    actions().getByRole("button", { name: en.archiveWizard.cancel }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: en.archiveWizard.cancelConfirm }),
  );

  await waitFor(() =>
    expect(screen.queryByTestId("archive-stepper")).toBeNull(),
  );
  expect(
    requests.filter(
      (request) =>
        request.method === "DELETE" &&
        request.url.pathname === "/api/database-previews/p1",
    ),
  ).toHaveLength(1);
});

test("closed preview", async () => {
  stubRoutes({ ...routes, "GET /api/archives/a1": [404, { status: 404 }] });
  renderAt({ pathname: PREVIEW, state: formState });

  send({ state: "ready", archiveId: "a1" });

  expect(await screen.findByText(en.databasePreview.gone)).toBeInTheDocument();
  expect(
    actions().getByRole("button", { name: en.archiveWizard.back }),
  ).toBeInTheDocument();
});

test("a preview that is gone before its stream opens", async () => {
  stubRoutes(routes);
  renderAt({ pathname: PREVIEW, state: formState });

  act(() => stream().refuse());

  expect(await screen.findByText(en.databasePreview.gone)).toBeInTheDocument();
});

test("preview page without a session", async () => {
  stubRoutes({ ...routes, "GET /api/archives/a1": [401, { status: 401 }] });
  renderAt({ pathname: PREVIEW, state: formState });

  send({ state: "ready", archiveId: "a1" });

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(screen.queryByText("Schemas (1)")).toBeNull();
});
