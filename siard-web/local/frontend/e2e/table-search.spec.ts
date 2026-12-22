import { expect, type Page, test } from "@playwright/test";
import en from "@siard-web/shared/i18n/en.json" with { type: "json" };
import { startAgent } from "./agent";
import { openArchive, testFile } from "./sample";

// Spec archive-browsing, requirement "Table search shows the match", scenarios "Match far down and to the right
// is scrolled into view" and "Match on the page already shown": the scroll needs a real layout.

const toggle = (name: string) =>
  en.archive.structure.toggle.replace("{{name}}", name);

/** Searches `term` with Next. */
async function search(page: Page, term: string) {
  await page.getByLabel(en.search.table.dialog.search).fill(term);
  await page.getByRole("button", { name: en.button.next, exact: true }).click();
}

/**
 * Checks that the marked cell is in row `row`, column `column`, and is scrolled into the grid's visible area: its
 * whole height below the column headers, which stay at the scroller's top, and its left edge, as far as the grid's
 * width allows: at 360 px the grid is narrower than one column.
 */
async function expectMarkedAndVisible(page: Page, row: number, column: number) {
  const cell = page.locator(".search-match");
  await expect(cell).toHaveCount(1);
  await expect(cell).toHaveAttribute("data-field", `c${column}`);
  await expect(
    page.locator(`[role="row"][data-id="${row}"] .search-match`),
  ).toHaveCount(1);
  // the grid scrolls once the rows are rendered; retry until its layout has settled
  await expect(async () => {
    const box = (await cell.boundingBox())!;
    const scroller = (await page
      .locator(".MuiDataGrid-virtualScroller")
      .boundingBox())!;
    const headers = (await page
      .locator(".MuiDataGrid-columnHeaders")
      .boundingBox())!;
    expect(box.x, "cell left").toBeGreaterThanOrEqual(scroller.x);
    expect(
      box.x + Math.min(box.width, scroller.width),
      "cell right",
    ).toBeLessThanOrEqual(scroller.x + scroller.width);
    expect(box.y, "cell top").toBeGreaterThanOrEqual(
      headers.y + headers.height,
    );
    expect(box.y + box.height, "cell bottom").toBeLessThanOrEqual(
      scroller.y + scroller.height,
    );
  }).toPass({ timeout: 5000 });
}

test("a match is scrolled into view in a small window", async ({ browser }) => {
  const agent = await startAgent(10);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width: 360, height: 640 },
  });
  try {
    const page = await context.newPage();
    await openArchive(page, agent.launchUrl, testFile("sfdbsakila.siard"));
    await page.getByRole("button", { name: toggle("Schemas (1)") }).click();
    await page.getByRole("button", { name: toggle("customer") }).click();
    await page.getByRole("link", { name: "Records (599)" }).click();
    await expect(page.getByTestId("row-count")).toHaveText("599");

    // on the page shown: WILSON is in row 7, last_name and email
    const rows = page.waitForRequest(/\/rows\?/, { timeout: 2000 }).then(
      () => true,
      () => false,
    );
    await search(page, "WILSON");
    await expectMarkedAndVisible(page, 7, 3);
    expect(await rows, "rows request for another page").toBe(false);

    // DELVALLE is only in row 597, on page 6
    await search(page, "DELVALLE");
    await expect(page).toHaveURL(/[?&]page=6\b/);
    await expectMarkedAndVisible(page, 597, 3);
  } finally {
    await context.close();
    agent.stop();
  }
});

// spec requirement "Table search shows its progress and can be stopped", scenario "The grid stays in place"
test("the status line does not move the grid", async ({ browser }) => {
  const agent = await startAgent(10);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width: 1280, height: 800 },
  });
  try {
    const page = await context.newPage();
    await openArchive(page, agent.launchUrl, testFile("sfdbsakila.siard"));
    await page.getByRole("button", { name: toggle("Schemas (1)") }).click();
    await page.getByRole("button", { name: toggle("customer") }).click();
    await page.getByRole("link", { name: "Records (599)" }).click();
    const grid = page.getByRole("grid");
    // the title, the row count and the rows are loaded, so nothing above the grid changes any more
    await expect(page.getByTestId("row-count")).toHaveText("599");
    await expect(page.locator('[role="row"][data-id="0"]')).toBeVisible();
    const before = (await grid.boundingBox())!;

    await search(page, "no such value anywhere");
    await expect(page.getByTestId("search-status")).toHaveText(
      en.archive.search.none,
    );

    expect((await grid.boundingBox())!.y, "grid top").toBe(before.y);
  } finally {
    await context.close();
    agent.stop();
  }
});
