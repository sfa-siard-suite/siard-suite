import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { i18n } from "@siard-web/shared";
import de from "@siard-web/shared/i18n/de.json";
import { jsonResponse } from "@siard-web/shared/test";
import { renderAt, systemInfo } from "./test/render";
import { type Answer, stubRoutes } from "./test/routes";

// Spec requirement "Language menu"

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

function aboutWithStore(put: Answer) {
  const requests = stubRoutes({
    "GET /api/system/info": [200, systemInfo],
    "PUT /api/settings/language": put,
  });
  renderAt("/about");
  return requests;
}

async function choose(name: string) {
  fireEvent.click(
    screen.getByRole("button", { name: i18n.t("menu.item.language") }),
  );
  fireEvent.click(screen.getByRole("menuitemradio", { name }));
  // the switch is awaited before the store request
  await screen.findByRole("button", { name: i18n.t("menu.item.language") });
}

test("switch the language", async () => {
  const requests = aboutWithStore([204]);
  await screen.findByText(systemInfo.appVersion, { exact: false });

  await choose("Deutsch");

  expect(screen.getByRole("button", { name: "Sprache" })).toBeInTheDocument();
  expect(screen.getByText(de.info.dialog.text)).toBeInTheDocument();
  const put = await waitFor(() => {
    const sent = requests.find((request) => request.method === "PUT");
    expect(sent).toBeDefined();
    return sent;
  });
  expect(put?.url.pathname).toBe("/api/settings/language");
  expect(JSON.parse(put!.body)).toEqual({ language: "de" });

  fireEvent.click(screen.getByRole("button", { name: "Sprache" }));
  expect(
    screen.getByRole("menuitemradio", { name: "Deutsch" }),
  ).toHaveAttribute("aria-checked", "true");
  expect(
    screen.getByRole("menuitemradio", { name: "English" }),
  ).toHaveAttribute("aria-checked", "false");
});

test("language names do not depend on the current language", async () => {
  await i18n.changeLanguage("it");
  aboutWithStore([204]);

  fireEvent.click(await screen.findByRole("button", { name: "Linguaggio" }));

  const names = within(screen.getByRole("menu"))
    .getAllByRole("menuitemradio")
    .map((item) => item.textContent);
  expect(names).toEqual(["Deutsch", "Français", "Italiano", "English"]);
});

test("store fails", async () => {
  aboutWithStore([500, { status: 500 }]);
  await screen.findByText(systemInfo.appVersion, { exact: false });

  await choose("Deutsch");

  expect(screen.getByText(de.info.dialog.text)).toBeInTheDocument();
  expect(await screen.findByText(de.language.saveError)).toBeInTheDocument();
});

test("choices made while storing wait, and only the last one is stored", async () => {
  const stored: string[] = [];
  let answerFirst: (response: Response) => void = () => {};
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      if (request.method !== "PUT") return jsonResponse(200, systemInfo);
      stored.push(JSON.parse(await request.text()).language);
      if (stored.length === 1) {
        return new Promise<Response>((resolve) => (answerFirst = resolve));
      }
      return new Response(null, { status: 204 });
    }),
  );
  renderAt("/about");
  await screen.findByText(systemInfo.appVersion, { exact: false });

  await choose("Français");
  await waitFor(() => expect(stored).toEqual(["fr"]));
  await choose("Italiano");
  await choose("Deutsch");
  expect(stored).toEqual(["fr"]);

  // the earlier choice fails after the later ones were made: its error is not shown
  answerFirst(jsonResponse(500, { status: 500 }));

  await waitFor(() => expect(stored).toEqual(["fr", "de"]));
  expect(screen.getByText(de.info.dialog.text)).toBeInTheDocument();
  expect(screen.queryByText(de.language.saveError)).not.toBeInTheDocument();
});

test("switch without a session", async () => {
  const requests = aboutWithStore([401, { status: 401 }]);
  await screen.findByText(systemInfo.appVersion, { exact: false });

  await choose("Deutsch");

  expect(screen.getByText(de.info.dialog.text)).toBeInTheDocument();
  expect(await screen.findByText(de.session.missing)).toBeInTheDocument();
  expect(window.location.search).not.toContain("token");
  expect(requests.some((request) => request.url.search.includes("token"))).toBe(
    false,
  );
});

test("no menu on the rejected launch link page", () => {
  stubRoutes({});
  renderAt("/launch-failed");

  expect(
    screen.queryByRole("button", { name: i18n.t("menu.item.language") }),
  ).not.toBeInTheDocument();
});
