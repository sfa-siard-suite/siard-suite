import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test } from "vitest";
import { i18n } from "@siard-web/shared";
import de from "@siard-web/shared/i18n/de.json";
import en from "@siard-web/shared/i18n/en.json";
import fr from "@siard-web/shared/i18n/fr.json";
import it from "@siard-web/shared/i18n/it.json";
import { RUNNING, reportRun } from "./test/archiveRun";
import { renderAt } from "./test/render";
import { type Answer, stubRoutes } from "./test/routes";
import { FakeEventSource } from "./test/setup";

// Spec local-web-archive-run: "Run indicator in the header" and "Closing the window during a run"

const DONE = { state: "done", records: 12345 };
const FAILED = { state: "failed", problem: "disk-full" };
const SEEN = "/api/archive-runs/r1/seen";

const run = (state: object) => ({
  runId: "r1",
  previewId: "p1",
  dbName: "mydb",
  kind: "full",
  requestedPath: "/data/mydb.siard",
  path: "/data/mydb.siard",
  metadata: { dataOwner: "City archive", dataOriginTimespan: "1998-2020" },
  storeLobsExternally: false,
  viewsAsTables: false,
  seen: false,
  state,
  tables: [],
});

let answer: Answer;
let requests: ReturnType<typeof stubRoutes>;
beforeEach(async () => {
  await i18n.changeLanguage("en");
  answer = [200, run(RUNNING)];
  requests = stubRoutes({
    "GET /api/archive-runs/r1": () => answer,
    [`PUT ${SEEN}`]: [204],
  });
});

const indicator = () => screen.queryByTestId("archive-run-indicator");
const link = (name: string) => screen.getByRole("link", { name });
const seenRequests = () =>
  requests.filter(
    ({ method, url }) => method === "PUT" && url.pathname === SEEN,
  ).length;
const goHome = () =>
  fireEvent.click(screen.getByRole("link", { name: "SIARD Suite" }));

describe("Run indicator in the header", () => {
  test("Progress on another page", async () => {
    renderAt("/");
    expect(indicator()).toBeNull();
    reportRun();
    expect(indicator()).toHaveTextContent(/^Archiving\s*58 %$/);
    fireEvent.mouseOver(link("Archiving 58 %: mydb"));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("mydb");

    fireEvent.click(link("Archiving 58 %: mydb"));
    expect(
      await screen.findByRole("heading", { name: "Archiving mydb" }),
    ).toBeInTheDocument();
    expect(indicator()).toBeNull();
    expect(requests.some(({ method }) => method === "DELETE")).toBe(false);
  });

  test("the tooltip is also shown on keyboard focus", async () => {
    renderAt("/");
    reportRun();
    expect(screen.queryByRole("tooltip")).toBeNull();
    act(() => link("Archiving 58 %: mydb").focus());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Archiving 58 %: mydb",
    );
  });

  test("Result until seen", async () => {
    // the start page after a reload: the stream sends the ended run first
    renderAt("/");
    reportRun({ state: DONE });
    answer = [200, run(DONE)];
    expect(indicator()).toHaveTextContent("Archiving done");
    expect(seenRequests()).toBe(0);

    fireEvent.click(link("Archiving done: mydb"));
    await screen.findByRole("heading", { name: en.archiveRun.done });
    await waitFor(() => expect(seenRequests()).toBe(1));
    reportRun({ state: DONE, seen: true });
    goHome();
    expect(screen.getByRole("region", { name: "SIARD" })).toBeInTheDocument();
    expect(indicator()).toBeNull();
  });

  test("Saved metadata in the header", () => {
    renderAt("/");
    reportRun({ kind: "metadata", state: { ...RUNNING, phase: "saving" } });
    expect(indicator()).toHaveTextContent(/^Saving metadata$/);
    reportRun({ kind: "metadata", state: { state: "done", records: null } });
    expect(indicator()).toHaveTextContent(/^Metadata saved$/);
    reportRun({ kind: "metadata", state: FAILED });
    expect(indicator()).toHaveTextContent(/^Saving failed$/);
  });

  test("Dismissed in another window", () => {
    renderAt("/");
    reportRun({ state: FAILED });
    expect(indicator()).toHaveTextContent("Archiving failed");
    // nothing is clicked here: the other window's dismissal arrives as an event
    reportRun({ state: FAILED, seen: true });
    expect(indicator()).toBeNull();
    expect(seenRequests()).toBe(0);
  });

  test("dismissed in this window", async () => {
    renderAt("/");
    reportRun({ state: FAILED });
    expect(indicator()).toHaveTextContent("Archiving failed");
    fireEvent.click(
      screen.getByRole("button", { name: en.archiveRun.indicator.dismiss }),
    );
    await waitFor(() => expect(seenRequests()).toBe(1));
    // the click alone does not hide it: every window, this one too, waits for the agent's event
    expect(indicator()).toHaveTextContent("Archiving failed");
    reportRun({ state: FAILED, seen: true });
    expect(indicator()).toBeNull();
  });

  test("Result seen on the run's page", async () => {
    renderAt("/archive/run/r1");
    reportRun();
    await screen.findByText("58 %");
    expect(seenRequests()).toBe(0);
    answer = [200, run(DONE)];
    reportRun({ state: DONE });
    await screen.findByRole("heading", { name: en.archiveRun.done });
    await waitFor(() => expect(seenRequests()).toBe(1));
    reportRun({ state: DONE, seen: true });
    goHome();
    expect(indicator()).toBeNull();
  });

  test("a cancelled run is not shown", () => {
    renderAt("/");
    reportRun();
    reportRun({ state: { state: "cancelled" } });
    expect(indicator()).toBeNull();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  test("Header without a session", () => {
    renderAt("/");
    act(() => FakeEventSource.find("/api/events")!.refuse());
    expect(indicator()).toBeNull();
    expect(document.body).not.toHaveTextContent("mydb");
  });

  test("a session that ends takes the run out of the header", () => {
    renderAt("/");
    reportRun();
    act(() => FakeEventSource.find("/api/events")!.refuse());
    expect(indicator()).toBeNull();
    expect(asksBeforeClosing()).toBe(false);
  });

  // an end is announced only if this window saw the run running: here it did, in the next test it did not
  test("the end is announced once, a percentage is not", () => {
    renderAt("/");
    const status = screen.getByRole("status");
    const announced: string[] = [];
    const observer = new MutationObserver(() => undefined);
    observer.observe(status, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    const collect = () => {
      if (observer.takeRecords().length > 0) {
        announced.push(status.textContent);
      }
    };
    reportRun();
    collect();
    reportRun({ state: { ...RUNNING, percent: 59 } });
    collect();
    reportRun({ state: DONE });
    collect();
    reportRun({ state: DONE, seen: true });
    collect();
    expect(announced).toEqual(["Archiving done: mydb"]);
    observer.disconnect();
  });

  test("an end from before a reload is not announced again", () => {
    renderAt("/");
    reportRun({ state: DONE });
    expect(indicator()).toHaveTextContent("Archiving done");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  test.each([
    ["de", de, "Archivierung 58 %: mydb"],
    ["fr", fr, "Archivage 58 % : mydb"],
    ["it", it, "Archiviazione 58 %: mydb"],
  ])("texts in %s", async (language, messages, name) => {
    await i18n.changeLanguage(language);
    renderAt("/");
    reportRun();
    expect(link(name)).toBeInTheDocument();
    reportRun({ state: DONE });
    expect(indicator()).toHaveTextContent(messages.archiveRun.indicator.done);
  });
});

/** Whether the page cancels a `beforeunload` event, so the browser asks before closing or reloading. */
function asksBeforeClosing() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("Closing the window during a run", () => {
  test("Browser asks", () => {
    renderAt("/");
    expect(asksBeforeClosing()).toBe(false);
    reportRun();
    expect(asksBeforeClosing()).toBe(true);
    reportRun({ state: DONE });
    expect(asksBeforeClosing()).toBe(false);
  });

  test("Navigation does not ask", async () => {
    const { router } = renderAt("/archive/run/r1", { before: ["/log"] });
    reportRun();
    await screen.findByText("58 %");
    goHome();
    expect(screen.getByRole("region", { name: "SIARD" })).toBeInTheDocument();
    await act(() => router.navigate(-1));
    await screen.findByText("58 %");
    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe("/log");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(requests.some(({ method }) => method === "DELETE")).toBe(false);
    expect(indicator()).toHaveTextContent("58 %");
  });
});
