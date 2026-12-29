import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import en from "@siard-web/shared/i18n/en.json";
import {
  CurrentArchiveRunContext,
  useAgentEvents,
  useCurrentArchiveRun,
} from "./api/events";
import { renderAt, systemInfo } from "./test/render";
import { FakeEventSource } from "./test/setup";

// the routes of the app shell
test("renders the start, about, archive and launch-failed routes", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : String(input);
      const body = url.includes("/api/system/info") ? systemInfo : [];
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }),
  );

  const start = renderAt("/");
  expect(screen.getByRole("region", { name: "SIARD" })).toBeInTheDocument();
  // Info is in the app menu, not in the toolbar
  expect(
    screen.queryByRole("link", { name: en.menu.item.info }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: en.menu.title }));
  expect(
    screen.getByRole("menuitem", { name: en.menu.item.info }),
  ).toHaveAttribute("href", "/about");
  expect(screen.queryByTestId("archive-stepper")).not.toBeInTheDocument();
  expect(screen.queryByTestId("wizard-actions")).not.toBeInTheDocument();
  start.unmount();

  const about = renderAt("/about");
  expect(
    await screen.findByRole("heading", { name: "SIARD Suite 2.2.168" }),
  ).toBeInTheDocument();
  expect(screen.queryByTestId("archive-stepper")).not.toBeInTheDocument();
  expect(screen.queryByTestId("wizard-actions")).not.toBeInTheDocument();
  about.unmount();

  const archive = renderAt("/archive");
  expect(
    await screen.findByRole("heading", { name: en.archive.title }),
  ).toBeInTheDocument();
  expect(screen.getByTestId("archive-stepper")).toBeInTheDocument();
  expect(screen.getByTestId("wizard-actions")).toBeInTheDocument();
  // a direct visit keeps the header and app menu
  expect(screen.getByRole("link", { name: "SIARD Suite" })).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: en.menu.title }),
  ).toBeInTheDocument();
  archive.unmount();

  const details = renderAt("/archive/connection?dbms=postgresql");
  expect(screen.getByTestId("archive-stepper")).toBeInTheDocument();
  expect(screen.getByTestId("wizard-actions")).toBeInTheDocument();
  details.unmount();

  renderAt("/launch-failed");
  expect(screen.getByRole("alert")).toHaveTextContent(en.launchFailed.text);
});

function RunConsumer() {
  const run = useCurrentArchiveRun();
  return <output>{run ? `${run.dbName} ${run.state.state}` : "none"}</output>;
}

function EventsHarness() {
  return (
    <CurrentArchiveRunContext value={useAgentEvents()}>
      <RunConsumer />
      <RunConsumer />
    </CurrentArchiveRunContext>
  );
}

// add-archive-run design D2
test("a window opens one event stream, and its archive run reaches every consumer", () => {
  render(<EventsHarness />);
  const streams = FakeEventSource.instances;
  expect(streams.map(({ url }) => url)).toEqual(["/api/events"]);
  const shown = () =>
    screen.getAllByRole("status").map((output) => output.textContent);

  act(() => streams[0].message({ type: "connected" }));
  expect(shown()).toEqual(["none", "none"]);
  act(() =>
    streams[0].message({
      type: "archiveRun",
      run: { runId: "r1", dbName: "mydb", state: { state: "running" } },
    }),
  );
  expect(shown()).toEqual(["mydb running", "mydb running"]);
  act(() => streams[0].message({ type: "archiveRun", run: null }));
  expect(shown()).toEqual(["none", "none"]);
  expect(streams).toHaveLength(1);
});

test("the app opens one event stream, also on the run's page", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}", { status: 404 })),
  );
  renderAt("/archive/run/r1");
  await screen.findByText(en.archiveRun.gone);
  expect(FakeEventSource.instances.map(({ url }) => url)).toEqual([
    "/api/events",
  ]);
});
