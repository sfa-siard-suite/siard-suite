import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import en from "@siard-web/shared/i18n/en.json" with { type: "json" };
import fr from "@siard-web/shared/i18n/fr.json" with { type: "json" };
import { startAgent } from "./agent";

// Spec requirement "Language menu" of local-web-ui, against the packaged agent: the narrow
// toolbar and the stored choice across a restart.

const WIDTH = 360;

test(`language menu and app menu at ${WIDTH}px`, async ({ browser }) => {
  const agent = await startAgent(10);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width: WIDTH, height: 800 },
  });
  try {
    const page = await context.newPage();
    await page.goto(agent.launchUrl);
    await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();

    await expect(
      page.getByRole("button", { name: en.menu.item.language }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: en.menu.title }),
    ).toBeVisible();
    expect(
      await page.locator("html").evaluate((element) => element.scrollWidth),
      "scroll width",
    ).toBeLessThanOrEqual(WIDTH);
  } finally {
    await context.close();
    agent.stop();
  }
});

test("choice survives a restart", async ({ browser }) => {
  const folder = mkdtempSync(join(tmpdir(), "siard-e2e-language-"));
  const database = join(folder, "siard-suite.db");
  try {
    const first = await startAgent(10, database);
    const firstContext = await browser.newContext({ locale: "en" });
    try {
      const page = await firstContext.newPage();
      await page.goto(first.launchUrl);
      await page.getByRole("button", { name: en.menu.item.language }).click();
      const stored = page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/settings/language") &&
          response.status() === 204,
      );
      await page.getByRole("menuitemradio", { name: "Français" }).click();
      await stored;
    } finally {
      await firstContext.close();
      first.stop();
      await first.exited;
    }

    const second = await startAgent(10, database);
    const secondContext = await browser.newContext({ locale: "en" });
    try {
      const page = await secondContext.newPage();
      await page.goto(second.launchUrl);
      await expect(
        page.getByRole("button", { name: fr.menu.item.language }),
      ).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    } finally {
      await secondContext.close();
      second.stop();
      await second.exited;
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
