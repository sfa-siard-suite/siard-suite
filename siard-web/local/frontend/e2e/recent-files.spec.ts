import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import en from "@siard-web/shared/i18n/en.json" with { type: "json" };
import { startAgent } from "./agent";

// Spec requirements "Open page" and "Remove from list on the open page" of local-web-recent-files,
// against the packaged agent: open via the chooser, reopen from the list, remove, at 360px.

const WIDTH = 360;
const SAMPLE = fileURLToPath(
  new URL(
    "../../../../siard-api/src/test/resources/testfiles/sample.siard",
    import.meta.url,
  ),
);

test(`recent files on /open at ${WIDTH}px`, async ({ browser }) => {
  const agent = await startAgent(10);
  // a long folder name checks that rows wrap instead of widening the page
  const folder = mkdtempSync(join(tmpdir(), "siard-e2e-recent-files-folder-"));
  const archive = join(folder, "sample.siard");
  copyFileSync(SAMPLE, archive);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width: WIDTH, height: 800 },
  });
  try {
    const page = await context.newPage();
    await page.goto(agent.launchUrl);
    await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();
    const origin = `http://127.0.0.1:${agent.port}`;
    const recent = page.getByRole("list", { name: en.open.recent });
    const row = page.getByRole("button", { name: /^sample\.siard/ });
    const close = page.getByRole("button", { name: en.inspect.close });

    await page.getByRole("button", { name: en.startPage.open }).click();
    await expect(page.getByText(en.open.empty)).toBeVisible();
    await page.getByRole("button", { name: en.open.chooseFile }).click();
    const dialog = page.getByRole("dialog", { name: en.fileChooser.titleOpen });
    const path = dialog.getByLabel(en.fileChooser.path);
    await path.fill(archive);
    await path.press("Enter");
    await dialog.getByRole("button", { name: en.fileChooser.open }).click();
    await expect(close).toBeVisible();

    await page.goto(`${origin}/open`);
    await expect(recent.getByRole("listitem")).toHaveCount(1);
    await expect(recent).toContainText(folder);
    expect(
      await page.locator("html").evaluate((element) => element.scrollWidth),
      "scroll width on /open",
    ).toBeLessThanOrEqual(WIDTH);

    await row.click();
    await expect(close).toBeVisible();

    await page.goto(`${origin}/open`);
    await page
      .getByRole("button", {
        name: en.open.remove.replace("{{name}}", "sample.siard"),
      })
      .click();
    await expect(page.getByText(en.open.empty)).toBeVisible();
    expect(existsSync(archive), "the file is kept").toBe(true);
  } finally {
    await context.close();
    agent.stop();
    rmSync(folder, { recursive: true, force: true });
  }
});
