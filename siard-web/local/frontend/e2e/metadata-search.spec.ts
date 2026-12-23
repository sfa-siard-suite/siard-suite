import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import en from "@siard-web/shared/i18n/en.json" with { type: "json" };
import { startAgent } from "./agent";

// Spec archive-metadata-search, requirements "Search hits" (scenario "Opening a hit") against the packaged agent,
// and "Search metadata button and dialog" (scenario "Narrow viewport"), which needs a real layout.

const SAMPLE = fileURLToPath(
  new URL(
    "../../../../siard-api/src/test/resources/testfiles/sample.siard",
    import.meta.url,
  ),
);

const S = en.archive.metadataSearch;

/** Opens `sample.siard` through the start page and the file chooser. */
async function openSample(page: Page, launchUrl: string) {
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

/** Opens the dialog and searches for `term` with Enter; returns the dialog. */
async function search(page: Page, term: string) {
  await page.getByRole("button", { name: S.open }).click();
  const dialog = page.getByRole("dialog", { name: S.title });
  const field = dialog.getByRole("textbox", { name: S.term });
  // the field has the focus once the dialog is open, so typing goes straight into it
  await expect(field).toBeFocused();
  await page.keyboard.type(term);
  await field.press("Enter");
  await expect(dialog.getByText(/^Found on /)).toBeVisible();
  return dialog;
}

test("a hit opens its page", async ({ browser }) => {
  const agent = await startAgent(10);
  const context = await browser.newContext({ locale: "en" });
  try {
    const page = await context.newPage();
    await openSample(page, agent.launchUrl);

    const dialog = await search(page, "tsimple");
    await dialog.getByRole("button", { name: /^Table TSIMPLE \(/ }).click();

    await expect(
      page.getByRole("heading", { name: "Table TSIMPLE" }),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } finally {
    await context.close();
    agent.stop();
  }
});

test("the dialog fits a narrow window", async ({ browser }) => {
  const agent = await startAgent(10);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width: 360, height: 800 },
  });
  try {
    const page = await context.newPage();
    await openSample(page, agent.launchUrl);

    const dialog = await search(page, "e");

    for (const control of [
      dialog.getByRole("textbox", { name: S.term }),
      dialog.getByRole("button", { name: S.search }),
      dialog.getByRole("button", { name: en.button.close }),
    ]) {
      await expect(control).toBeInViewport();
    }
    const { scrollWidth, clientWidth } = await dialog.evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    }));
    expect(scrollWidth, "dialog scrollWidth").toBeLessThanOrEqual(clientWidth);
  } finally {
    await context.close();
    agent.stop();
  }
});
