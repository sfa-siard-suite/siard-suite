import { focusManager } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, onTestFinished, test } from "vitest";
import { i18n } from "@siard-web/shared";
import en from "@siard-web/shared/i18n/en.json";
import { RUNNING, reportRun } from "../test/archiveRun";
import { renderAt } from "../test/render";
import { type Routes, stubRoutes } from "../test/routes";
import { FakeEventSource } from "../test/setup";

// Spec local-web-archive-wizard: "Wizard pages during a run"

const MESSAGE =
  "mydb is being archived (58 %). You can archive another database when it has finished.";
const REASON =
  "mydb is being archived. You can archive another database when it has finished.";
const PREVIEW_EVENTS = "/api/database-previews/p1/events";

const routes: Routes = {
  "GET /api/dbms": [
    200,
    [
      {
        id: "postgresql",
        name: "PostgreSQL",
        kind: "server",
        fields: [
          { key: "host", type: "text", required: true },
          { key: "password", type: "password", required: true },
        ],
        examples: { host: "db.example.org", port: "5432" },
      },
    ],
  ],
  "GET /api/connections": [
    200,
    [{ id: 7, name: "Saved one", dbmsId: "postgresql", host: "h" }],
  ],
  "GET /api/archives/a1": [
    200,
    {
      dbName: "mydb",
      dataOwner: "(...)",
      dataOriginTimespan: "(...)",
      schemas: [],
    },
  ],
  // these tests only follow "Show progress" to the run's page; what it shows is tested in ArchiveRunView.test.tsx
  "GET /api/archive-runs/r1": [404, { status: 404 }],
  "POST /api/database-previews": [202, { previewId: "p2" }],
};

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

const actions = () =>
  within(screen.getByTestId("wizard-actions"))
    .getAllByRole("button")
    .map((button) => button.textContent);
const connect = () =>
  screen.getByRole("button", { name: en.connections.connect });
const owner = () => screen.findByLabelText(/^Data owner/);

async function previewReady() {
  await waitFor(() =>
    expect(FakeEventSource.find(PREVIEW_EVENTS)).toBeDefined(),
  );
  act(() =>
    FakeEventSource.find(PREVIEW_EVENTS)!.emit("state", {
      state: "ready",
      archiveId: "a1",
    }),
  );
}

describe("Wizard pages during a run", () => {
  test.each(["/archive", "/archive/preview/p1", "/archive/metadata/p1"])(
    "Wizard opened during a run: %s",
    async (path) => {
      const requests = stubRoutes(routes);
      const { router } = renderAt("/");
      reportRun();
      await act(() => router.navigate(path));

      expect(screen.getByText(MESSAGE)).toBeInTheDocument();
      expect(screen.queryByText("Saved one")).toBeNull();
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(requests.map(({ url }) => url.pathname)).not.toContain(
        "/api/archives/a1",
      );
      expect(actions()).toEqual([en.archiveWizard.back]);

      fireEvent.click(
        screen.getByRole("link", { name: en.archiveRun.showProgress }),
      );
      expect(router.state.location.pathname).toBe("/archive/run/r1");
      expect(screen.queryByText(MESSAGE)).toBeNull();
    },
  );

  test("Back leads to the start page", async () => {
    stubRoutes(routes);
    const { router } = renderAt("/");
    reportRun();
    await act(() => router.navigate("/archive/metadata/p1"));
    fireEvent.click(
      screen.getByRole("button", { name: en.archiveWizard.back }),
    );
    expect(router.state.location.pathname).toBe("/");
  });

  test("Connection details in another window", async () => {
    const requests = stubRoutes(routes);
    renderAt("/archive/connection?dbms=postgresql");
    const host = await screen.findByLabelText(/^Host/);
    fireEvent.change(host, { target: { value: "typed.example.org" } });
    fireEvent.change(screen.getByLabelText(/^Password/), {
      target: { value: "s3cret" },
    });
    connect().focus();

    reportRun();
    expect(screen.getByText(MESSAGE)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Host/)).toHaveValue("typed.example.org");
    expect(connect()).toHaveAttribute("aria-disabled", "true");
    expect(connect()).toHaveFocus();
    fireEvent.mouseOver(connect());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(REASON);
    fireEvent.click(connect());
    fireEvent.submit(host.closest("form")!);
    expect(requests.some(({ method }) => method === "POST")).toBe(false);

    reportRun({ state: { state: "cancelled" } });
    expect(screen.queryByText(MESSAGE)).toBeNull();
    expect(screen.getByLabelText(/^Host/)).toHaveValue("typed.example.org");
    expect(connect()).not.toHaveAttribute("aria-disabled");
    fireEvent.click(connect());
    await waitFor(() =>
      expect(requests.some(({ method }) => method === "POST")).toBe(true),
    );
  });

  // Spec local-web-database-preview
  test("Refusal shown on the connection details", async () => {
    stubRoutes({
      ...routes,
      "POST /api/database-previews": [
        409,
        { type: "urn:siard-suite:archive-run-running", status: 409 },
      ],
    });
    renderAt("/archive/connection?dbms=postgresql");
    fireEvent.change(await screen.findByLabelText(/^Host/), {
      target: { value: "typed.example.org" },
    });
    fireEvent.change(screen.getByLabelText(/^Password/), {
      target: { value: "s3cret" },
    });
    fireEvent.click(connect());
    expect(
      await screen.findByText(en.archiveRun.start.running),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Host/)).toHaveValue("typed.example.org");

    // the event arrives: said once, and no longer once the run has ended
    reportRun();
    expect(screen.queryByText(en.archiveRun.start.running)).toBeNull();
    expect(screen.getByText(MESSAGE)).toBeInTheDocument();
    reportRun({ state: { state: "cancelled" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("Window regains focus during a run", async () => {
    // the focus state is global; later tests need the browser's again
    onTestFinished(() => focusManager.setFocused(undefined));
    const requests = stubRoutes(routes);
    renderAt("/archive/metadata/p1");
    await previewReady();
    fireEvent.change(await owner(), { target: { value: "City archive" } });
    /** How many requests a regained focus triggers. */
    const requestsOnFocus = async () => {
      const before = requests.length;
      await act(async () => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
        // a request goes out only after the focus change
        await new Promise((resolve) => setTimeout(resolve));
      });
      return requests.length - before;
    };
    // without a run, the page loads the preview's archive again
    expect(await requestsOnFocus()).toBe(1);

    reportRun();
    expect(await requestsOnFocus()).toBe(0);
    expect(screen.getByText(MESSAGE)).toBeInTheDocument();
    expect(screen.queryByText(en.databasePreview.gone)).toBeNull();

    // the entered values are still there when the run has ended
    reportRun({ state: { state: "cancelled" } });
    await previewReady();
    expect(await owner()).toHaveValue("City archive");
  });

  test("Wizard during a run without a session", async () => {
    stubRoutes({
      "GET /api/dbms": [401, { status: 401 }],
      "GET /api/connections": [401, { status: 401 }],
    });
    renderAt("/archive");
    act(() => FakeEventSource.find("/api/events")!.refuse());
    // one in each section, "New connection" and "Saved connections": each loads its own data
    await waitFor(() =>
      expect(screen.getAllByText(en.session.missing)).toHaveLength(2),
    );
    expect(document.body).not.toHaveTextContent("mydb");
  });

  test("a metadata run shows no percentage", async () => {
    stubRoutes(routes);
    renderAt("/archive");
    reportRun({ kind: "metadata", state: { ...RUNNING, phase: "saving" } });
    expect(screen.getByText(REASON)).toBeInTheDocument();
  });
});
