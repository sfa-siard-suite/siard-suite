import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import en from "@siard-web/shared/i18n/en.json" with { type: "json" };
import { startAgent } from "./agent";
import { openSample } from "./sample";

// Spec local-web-table-export (change add-html-table-export) against the packaged agent: export TSIMPLE of
// sample.siard into a temp folder, and the export dialog at 360 px.

/** Opens the export dialog of sample.siard, checks TSIMPLE and chooses `folder`. */
async function chooseTsimple(page: Page, launchUrl: string, folder: string) {
  await openSample(page, launchUrl);
  await page
    .getByRole("button", { name: en.export.button, exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: en.export.title });
  await dialog.getByRole("checkbox", { name: "TSIMPLE" }).check();
  await dialog.getByRole("button", { name: en.export.chooseFolder }).click();
  const chooser = page.getByRole("dialog", {
    name: en.fileChooser.titleFolder,
  });
  const path = chooser.getByLabel(en.fileChooser.path);
  await path.fill(folder);
  await path.press("Enter");
  await chooser
    .getByRole("button", { name: en.fileChooser.chooseFolder })
    .click();
  await expect(dialog.getByText(folder)).toBeVisible();
  return dialog;
}

for (const width of [1280, 360]) {
  test(`export TSIMPLE of sample.siard at ${width} px`, async ({ browser }) => {
    const agent = await startAgent(10);
    const folder = mkdtempSync(join(tmpdir(), "siard-e2e-export-"));
    const context = await browser.newContext({
      locale: "en",
      viewport: { width, height: 800 },
    });
    try {
      const page = await context.newPage();
      const dialog = await chooseTsimple(page, agent.launchUrl, folder);

      // nothing in the dialog or the page scrolls sideways
      for (const element of [
        page.locator("html"),
        dialog.locator(".MuiDialogContent-root"),
      ]) {
        expect(
          await element.evaluate(
            (node) => node.scrollWidth <= node.clientWidth,
          ),
        ).toBe(true);
      }

      await dialog.getByRole("button", { name: en.export.start }).click();
      await expect(dialog.getByText(en.export.done)).toBeVisible();
      expect(existsSync(join(folder, "SampleSchema", "TSIMPLE.html"))).toBe(
        true,
      );
      await dialog.getByRole("button", { name: en.export.close }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    } finally {
      await context.close();
      agent.stop();
      rmSync(folder, { recursive: true, force: true });
    }
  });
}
