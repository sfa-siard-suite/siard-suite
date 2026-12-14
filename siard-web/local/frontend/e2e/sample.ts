import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";
import en from "@siard-web/shared/i18n/en.json" with { type: "json" };

const SAMPLE = fileURLToPath(
  new URL(
    "../../../../siard-api/src/test/resources/testfiles/sample.siard",
    import.meta.url,
  ),
);

/** Opens `sample.siard` through the start page and the file chooser. */
export async function openSample(page: Page, launchUrl: string) {
  await page.goto(launchUrl);
  await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();
  await page.getByRole("button", { name: en.startPage.open }).click();
  await page.getByRole("button", { name: en.open.chooseFile }).click();
  const dialog = page.getByRole("dialog", { name: en.fileChooser.titleOpen });
  const path = dialog.getByLabel(en.fileChooser.path);
  await path.fill(SAMPLE);
  await path.press("Enter");
  await dialog.getByRole("button", { name: en.fileChooser.open }).click();
  await expect(page.getByRole("navigation")).toBeVisible();
}
