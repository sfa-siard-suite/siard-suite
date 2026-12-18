import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test } from "vitest";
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

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

function showLog(log: Routes[string], reveal: Answer = [204]) {
  const requests = stubRoutes({
    "GET /api/log": log,
    "POST /api/files/reveal": reveal,
  });
  renderAt("/log");
  return requests;
}

test("lines and actions", async () => {
  showLog([200, { fileName, path, lines: lines(151, 250) }]);

  expect(await screen.findByText(fileName)).toBeInTheDocument();
  expect(shownLines()).toEqual(lines(151, 250));
  expect(
    screen.getByRole("button", { name: en.log.refresh }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: en.log.download }),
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
      { fileName, path, lines: calls === 1 ? ["old"] : ["old", "new"] },
    ];
  });
  await screen.findByText(fileName);

  fireEvent.click(screen.getByRole("button", { name: en.log.refresh }));

  await waitFor(() => expect(shownLines()).toEqual(["old", "new"]));
});

test("download", async () => {
  showLog([200, { fileName, path, lines: ["a"] }]);

  const download = await screen.findByRole("link", { name: en.log.download });

  expect(download).toHaveAttribute("href", "/api/log/file");
  expect(download).toHaveAttribute("download", fileName);
});

test("show in file browser", async () => {
  const requests = showLog([200, { fileName, path, lines: ["a"] }]);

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
  showLog([200, { fileName, path, lines: ["kept"] }], [503, { status: 503 }]);

  fireEvent.click(
    await screen.findByRole("button", { name: en.fileChooser.reveal }),
  );

  expect(
    await screen.findByText(en.fileChooser.error.revealFailed),
  ).toBeInTheDocument();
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
