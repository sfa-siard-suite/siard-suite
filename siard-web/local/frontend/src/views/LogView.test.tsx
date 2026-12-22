import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { i18n } from "@siard-web/shared";
import en from "@siard-web/shared/i18n/en.json";
import { renderAt } from "../test/render";
import { type Answer, type Routes, stubRoutes } from "../test/routes";

// Spec requirement "Log page"; "Narrow window" is in e2e/log.spec.ts

const fileName = "siard-suite-local-2026-12-17T09-00-00-42.log";
const path = `/home/user/.local/share/siard-suite-web/logs/${fileName}`;

function lines(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, i) => `line ${from + i}`);
}

function shownLines() {
  return screen.getByLabelText(en.log.title).textContent?.split("\n");
}

const saved: { name: string; href: string }[] = [];

beforeEach(async () => {
  await i18n.changeLanguage("en");
  saved.length = 0;
  // jsdom neither creates object URLs nor downloads: record what would be saved
  // (each test file runs in its own environment, so these stay in this file)
  URL.createObjectURL = () => "blob:log";
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({ name: this.download, href: this.href });
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function showLog(
  log: Routes[string],
  reveal: Answer = [204],
  file: Answer = [200, "line 1\n"],
) {
  const requests = stubRoutes({
    "GET /api/log": log,
    "POST /api/files/reveal": reveal,
    "GET /api/log/file": file,
  });
  renderAt("/log");
  return requests;
}

test("lines and actions", async () => {
  showLog([200, { fileName, path, lines: lines(151, 250), truncated: true }]);

  expect(await screen.findByText(fileName)).toBeInTheDocument();
  expect(shownLines()).toEqual(lines(151, 250));
  expect(
    screen.getByText(en.log.lastLines.replace("{{count}}", "100")),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: en.log.refresh }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: en.log.download }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: en.fileChooser.reveal }),
  ).toBeInTheDocument();
});

test("refresh shows new lines", async () => {
  let calls = 0;
  showLog((): Answer => {
    calls++;
    return [
      200,
      {
        fileName,
        path,
        lines: calls === 1 ? ["old"] : ["old", "new"],
        truncated: false,
      },
    ];
  });
  await screen.findByText(fileName);

  fireEvent.click(screen.getByRole("button", { name: en.log.refresh }));

  await waitFor(() => expect(shownLines()).toEqual(["old", "new"]));
});

test("the time of the last read is shown and moves on with refresh", async () => {
  const now = vi.spyOn(Date, "now");
  const first = new Date(2026, 11, 17, 9, 0, 0).getTime();
  const second = new Date(2026, 11, 17, 9, 0, 5).getTime();
  const readAt = (time: number) =>
    en.log.readAt.replace(
      "{{time}}",
      new Date(time).toLocaleTimeString("en", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
    );
  now.mockReturnValue(first);
  showLog([200, { fileName, path, lines: ["a"], truncated: false }]);
  expect(await screen.findByText(readAt(first))).toBeInTheDocument();

  now.mockReturnValue(second);
  fireEvent.click(screen.getByRole("button", { name: en.log.refresh }));

  expect(await screen.findByText(readAt(second))).toBeInTheDocument();
});

test("download saves the fetched file under its name", async () => {
  const requests = showLog([
    200,
    { fileName, path, lines: ["a"], truncated: false },
  ]);

  fireEvent.click(await screen.findByRole("button", { name: en.log.download }));

  await waitFor(() =>
    expect(saved).toEqual([{ name: fileName, href: "blob:log" }]),
  );
  expect(
    requests.some((request) => request.url.pathname === "/api/log/file"),
  ).toBe(true);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test.each([
  [401, en.session.missing],
  [404, en.log.notFound],
  [500, en.log.downloadError],
])("download answering %i saves nothing", async (status, text) => {
  showLog(
    [200, { fileName, path, lines: ["kept"], truncated: false }],
    [204],
    [status, { status }],
  );

  fireEvent.click(await screen.findByRole("button", { name: en.log.download }));

  expect(await screen.findByText(text)).toBeInTheDocument();
  expect(saved).toEqual([]);
  expect(shownLines()).toEqual(["kept"]);
});

test("show in file browser", async () => {
  const requests = showLog([
    200,
    { fileName, path, lines: ["a"], truncated: false },
  ]);

  fireEvent.click(
    await screen.findByRole("button", { name: en.fileChooser.reveal }),
  );

  await waitFor(() => {
    const reveal = requests.find((request) => request.method === "POST");
    expect(reveal?.url.pathname).toBe("/api/files/reveal");
    expect(JSON.parse(reveal!.body)).toEqual({ path });
  });
});

test("file browser cannot be opened", async () => {
  showLog(
    [200, { fileName, path, lines: ["kept"], truncated: false }],
    [503, { status: 503 }],
  );

  fireEvent.click(
    await screen.findByRole("button", { name: en.fileChooser.reveal }),
  );

  expect(
    await screen.findByText(en.fileChooser.error.revealFailed),
  ).toBeInTheDocument();
  expect(shownLines()).toEqual(["kept"]);
});

test("the whole file has no line-limit note", async () => {
  showLog([200, { fileName, path, lines: lines(1, 100), truncated: false }]);

  await screen.findByText(fileName);

  expect(
    screen.queryByText(en.log.lastLines.replace("{{count}}", "100")),
  ).not.toBeInTheDocument();
});

test("file browser without a session", async () => {
  showLog(
    [200, { fileName, path, lines: ["kept"], truncated: false }],
    [401, { status: 401 }],
  );

  fireEvent.click(
    await screen.findByRole("button", { name: en.fileChooser.reveal }),
  );

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(
    screen.queryByText(en.fileChooser.error.revealFailed),
  ).not.toBeInTheDocument();
  expect(shownLines()).toEqual(["kept"]);
});

test.each([404, 500])("log cannot be read (%i)", async (status) => {
  showLog([status, { status }]);

  expect(await screen.findByText(en.log.loadError)).toBeInTheDocument();
  expect(screen.queryByLabelText(en.log.title)).not.toBeInTheDocument();
});

test("page without a session", async () => {
  const requests = showLog([401, { status: 401 }]);

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(screen.queryByLabelText(en.log.title)).not.toBeInTheDocument();
  expect(window.location.search).not.toContain("token");
  expect(requests.some((request) => request.url.search.includes("token"))).toBe(
    false,
  );
});
