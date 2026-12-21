import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, expect, test } from "vitest";
import { i18n } from "@siard-web/shared";
import en from "@siard-web/shared/i18n/en.json";
import { renderAt, systemInfo } from "./test/render";
import { stubRoutes } from "./test/routes";

// Spec requirement "App menu"; "Unsaved changes ask before leaving" is in ArchiveEditing.test.tsx

const log = {
  fileName: "siard-suite-local-2026-12-17T09-00-00-42.log",
  path: "/home/user/.local/share/siard-suite-web/logs/siard-suite-local-2026-12-17T09-00-00-42.log",
  lines: ["first", "last"],
  truncated: false,
};

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

function openMenu(name = en.menu.title) {
  fireEvent.click(screen.getByRole("button", { name }));
}

test("open Info and Log file", async () => {
  stubRoutes({
    "GET /api/system/info": [200, systemInfo],
    "GET /api/log": [200, log],
  });
  renderAt("/");
  expect(
    screen.queryByRole("link", { name: en.menu.item.info }),
  ).not.toBeInTheDocument();

  openMenu();
  fireEvent.click(screen.getByRole("menuitem", { name: en.menu.item.info }));
  expect(
    await screen.findByRole("heading", { name: "SIARD Suite 2.2.168" }),
  ).toBeInTheDocument();

  openMenu();
  fireEvent.click(
    screen.getByRole("menuitem", { name: en.menu.item.showLogFile }),
  );
  expect(
    await screen.findByRole("heading", { name: en.log.title }),
  ).toBeInTheDocument();
});

test("menu entries in the interface language", async () => {
  await i18n.changeLanguage("de");
  stubRoutes({});
  renderAt("/");

  openMenu("Menü");

  const entries = within(screen.getByRole("menu"))
    .getAllByRole("menuitem")
    .map((item) => item.textContent);
  expect(entries).toEqual(["Info", "Logdateien anzeigen"]);
});

test("no app menu on the rejected launch link page", () => {
  stubRoutes({});
  renderAt("/launch-failed");

  expect(
    screen.queryByRole("button", { name: en.menu.title }),
  ).not.toBeInTheDocument();
});

test("menu without a session", async () => {
  const requests = stubRoutes({ "GET /api/log": [401, { status: 401 }] });
  renderAt("/");

  openMenu();
  fireEvent.click(
    screen.getByRole("menuitem", { name: en.menu.item.showLogFile }),
  );

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(screen.queryByText("first")).not.toBeInTheDocument();
  expect(window.location.search).not.toContain("token");
  expect(requests.some((request) => request.url.search.includes("token"))).toBe(
    false,
  );
});
