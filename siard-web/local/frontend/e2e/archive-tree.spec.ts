import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import en from "@siard-web/shared/i18n/en.json" with { type: "json" };
import { startAgent } from "./agent";

// Spec requirement "Schema groups in the structure tree" of archive-browsing, scenario "Toggles on
// the left, depth by indentation": positions need a real layout, which the unit tests lack.

const SAMPLE = fileURLToPath(
  new URL(
    "../../../../siard-api/src/test/resources/testfiles/sample.siard",
    import.meta.url,
  ),
);

const toggleName = (name: string) =>
  en.archive.structure.toggle.replace("{{name}}", name);

/**
 * The left edge, in page pixels, of a toggle or of a name's text: a leaf's link spans the row and
 * is indented by its padding, so the text shows where a name starts.
 */
async function leftOf(page: Page, role: "button" | "link", name: string) {
  const element = page.getByRole(role, { name, exact: true });
  const box = await (
    role === "link" ? element.getByText(name, { exact: true }) : element
  ).boundingBox();
  expect(box, `${role} ${name}`).not.toBeNull();
  return box!.x;
}

test("tree toggles on the left, depth by indentation", async ({ browser }) => {
  const agent = await startAgent(10);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width: 1280, height: 800 },
  });
  try {
    const page = await context.newPage();
    await page.goto(agent.launchUrl);
    await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();
    await page.getByRole("button", { name: en.startPage.open }).click();
    await page.getByRole("button", { name: en.open.chooseFile }).click();
    const dialog = page.getByRole("dialog", { name: en.fileChooser.titleOpen });
    const path = dialog.getByLabel(en.fileChooser.path);
    await path.fill(SAMPLE);
    await path.press("Enter");
    await dialog.getByRole("button", { name: en.fileChooser.open }).click();

    await page.getByRole("button", { name: toggleName("Schemas (1)") }).click();
    await page.getByRole("button", { name: toggleName("TSIMPLE") }).click();
    await expect(
      page.getByRole("link", { name: "Columns (25)" }),
    ).toBeVisible();

    // the foldable rows, from the top down: each toggle is left of its name
    const foldable = ["Schemas (1)", "SampleSchema", "Tables (2)", "TSIMPLE"];
    for (const name of foldable) {
      expect(
        await leftOf(page, "button", toggleName(name)),
        `toggle of ${name}`,
      ).toBeLessThan(await leftOf(page, "link", name));
    }
    // and each name starts further right than the one of the row above
    const names = [...foldable, "Columns (25)"];
    for (let row = 1; row < names.length; row++) {
      expect(
        await leftOf(page, "link", names[row]),
        `${names[row]} below ${names[row - 1]}`,
      ).toBeGreaterThan(await leftOf(page, "link", names[row - 1]));
    }
  } finally {
    await context.close();
    agent.stop();
  }
});
