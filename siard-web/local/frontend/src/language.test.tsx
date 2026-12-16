import { cleanup, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { renderAt, systemInfo } from "./test/render";
import en from "@siard-web/shared/i18n/en.json";
import fr from "@siard-web/shared/i18n/fr.json";
import it from "@siard-web/shared/i18n/it.json";
import { i18n, startLanguage } from "@siard-web/shared";
import { stubRoutes } from "./test/routes";
import { applyStoredLanguage, followInterfaceLanguage } from "./storedLanguage";

// Spec requirement "Interface language": on load the frontend picks startLanguage(navigator),
// then the language the agent stored, if any (applyStoredLanguage, awaited before rendering)

type Browser = Pick<Navigator, "languages" | "language">;

async function loadAboutWith(browser: Browser) {
  await i18n.changeLanguage(startLanguage(browser));
  // no language stored
  stubRoutes({
    "GET /api/settings": [200, { language: null }],
    "GET /api/system/info": [200, systemInfo],
  });
  await applyStoredLanguage("/about");
  renderAt("/about");
  await screen.findByRole("heading", { name: "SIARD Suite 2.2.168" });
}

// the About description shows the language
test("supported browser language", async () => {
  await loadAboutWith({ languages: ["fr-CH", "de"], language: "fr-CH" });

  expect(screen.getByText(fr.info.dialog.text)).toBeInTheDocument();
});

test("unsupported browser language", async () => {
  await loadAboutWith({ languages: ["es"], language: "es" });

  expect(screen.getByText(en.info.dialog.text)).toBeInTheDocument();
});

test("malformed language value", async () => {
  const consoleError = vi.spyOn(console, "error");
  const malformed = [
    { languages: [""], language: "" },
    { languages: [], language: "" },
    { languages: ["-", "%%"], language: "-" },
    { languages: undefined, language: undefined },
  ] as unknown as Browser[];

  for (const browser of malformed) {
    await loadAboutWith(browser);
    expect(screen.getByText(en.info.dialog.text)).toBeInTheDocument();
    cleanup();
  }

  expect(consoleError).not.toHaveBeenCalled();
});

test("stored language wins over the browser language", async () => {
  await i18n.changeLanguage(
    startLanguage({ languages: ["de-CH"], language: "de-CH" }),
  );
  stubRoutes({
    "GET /api/settings": [200, { language: "it" }],
    "GET /api/system/info": [200, systemInfo],
  });

  // main.tsx renders only after this has resolved, so no German text is shown before
  await applyStoredLanguage("/about");
  expect(i18n.language).toBe("it");
  renderAt("/about");

  expect(await screen.findByText(it.info.dialog.text)).toBeInTheDocument();
});

test("stored language cannot be read", async () => {
  await i18n.changeLanguage(
    startLanguage({ languages: ["fr-CH"], language: "fr-CH" }),
  );
  stubRoutes({
    "GET /api/settings": [500, { status: 500 }],
    "GET /api/system/info": [200, systemInfo],
  });

  await applyStoredLanguage("/about");
  renderAt("/about");

  expect(await screen.findByText(fr.info.dialog.text)).toBeInTheDocument();
});

test("start without a session", async () => {
  await i18n.changeLanguage(
    startLanguage({ languages: ["fr-CH"], language: "fr-CH" }),
  );
  const requests = stubRoutes({
    "GET /api/settings": [401, { status: 401 }],
    "GET /api/system/info": [401, { status: 401 }],
  });

  await applyStoredLanguage("/about");
  renderAt("/about");

  expect(await screen.findByText(fr.session.missing)).toBeInTheDocument();
  expect(screen.queryByText(/2\.2\.168/)).not.toBeInTheDocument();
  expect(window.location.search).not.toContain("token");
  expect(requests.some((request) => request.url.search.includes("token"))).toBe(
    false,
  );
});

test("the agent is not asked on the rejected launch link page", async () => {
  const requests = stubRoutes({});

  await applyStoredLanguage("/launch-failed");

  expect(requests).toHaveLength(0);
});

test("html lang follows the interface language", async () => {
  followInterfaceLanguage();

  await i18n.changeLanguage("fr");

  expect(document.documentElement.lang).toBe("fr");
});
