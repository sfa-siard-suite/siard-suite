import { expect, test } from "@playwright/test";
import en from "@siard-web/shared/i18n/en.json" with { type: "json" };
import { startAgent } from "./agent";

// Spec requirements "Log page" ("Narrow window") of local-web-log-file and "App menu" of
// local-web-ui, against the packaged agent at 360 px.

const WIDTH = 360;

test(`log page through the app menu at ${WIDTH}px`, async ({ browser }) => {
  const agent = await startAgent(10);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width: WIDTH, height: 800 },
  });
  try {
    const page = await context.newPage();
    await page.goto(agent.launchUrl);
    await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();

    await page.getByRole("button", { name: en.menu.title }).click();
    await page
      .getByRole("menuitem", { name: en.menu.item.showLogFile })
      .click();
    await expect(page).toHaveURL(/\/log$/);

    const box = page.getByLabel(en.log.title);
    // the agent's own lines (class names, paths) are wider than 360 px
    await expect(box).toContainText("Listening on");
    expect(
      await box.evaluate(
        (element) => element.scrollWidth > element.clientWidth,
      ),
      "long lines scroll within the box",
    ).toBe(true);
    expect(
      await page.locator("html").evaluate((element) => element.scrollWidth),
      "page scroll width",
    ).toBeLessThanOrEqual(WIDTH);
    for (const name of [
      en.log.refresh,
      en.log.download,
      en.fileChooser.reveal,
    ]) {
      await expect(page.getByRole("button", { name })).toBeVisible();
    }

    // Download fetches the file first and saves it under its name
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: en.log.download }).click();
    expect((await download).suggestedFilename()).toMatch(
      /^siard-suite-local-.+\.log$/,
    );
  } finally {
    await context.close();
    agent.stop();
  }
});
