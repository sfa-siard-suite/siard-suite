import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import en from "@siard-web/shared/i18n/en.json" with { type: "json" };
import { type Agent, startAgent } from "./agent";

// Spec archive-metadata-editing and local-web-archive-inspection (change edit-archive-metadata), against the
// packaged agent and real files: Save, Save as, the leave dialog, two tabs on one file, a SIARD 1.0 archive
// and the action bar at 360 px; and of change edit-metadata-page-navigation: back, reload, leaving in
// another tab and the tree's title.

const TEST_FILES = "../../../../siard-api/src/test/resources/testfiles/";
const SAMPLE = fileURLToPath(
  new URL(`${TEST_FILES}sample.siard`, import.meta.url),
);
const SQL1999 = fileURLToPath(
  new URL(`${TEST_FILES}sql1999.siard`, import.meta.url),
);
const edit = en.archive.edit;
const DESCRIPTION = en.archive.metadata.description;
const ORIGINAL = "SIARD File generated using the SIARD API";

interface Setup {
  agent: Agent;
  context: BrowserContext;
  page: Page;
  folder: string;
  /** The writable copy of sample.siard. */
  archive: string;
}

/** Starts the agent, copies sample.siard into a temp folder and connects a page. */
async function setUp(browser: Browser, width = 1280): Promise<Setup> {
  const agent = await startAgent(10);
  const folder = mkdtempSync(join(tmpdir(), "siard-e2e-edit-"));
  const archive = join(folder, "sample.siard");
  copyFileSync(SAMPLE, archive);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width, height: 800 },
  });
  const page = await context.newPage();
  await page.goto(agent.launchUrl);
  await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();
  return { agent, context, page, folder, archive };
}

async function tearDown({ agent, context, folder }: Setup) {
  await context.close();
  agent.stop();
  rmSync(folder, { recursive: true, force: true });
}

/** Opens `file` through the open page and its chooser. */
async function open(page: Page, port: number, file: string) {
  await page.goto(`http://127.0.0.1:${port}/open`);
  await page.getByRole("button", { name: en.open.chooseFile }).click();
  const dialog = page.getByRole("dialog", { name: en.fileChooser.titleOpen });
  const path = dialog.getByLabel(en.fileChooser.path);
  await path.fill(file);
  await path.press("Enter");
  await dialog.getByRole("button", { name: en.fileChooser.open }).click();
  await expect(page.getByRole("navigation")).toBeVisible();
}

const description = (page: Page) =>
  page.getByRole("textbox", { name: DESCRIPTION, exact: true });

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function saveWithOverwrite(page: Page) {
  await button(page, edit.save).click();
  await page
    .getByRole("dialog", { name: "Overwrite sample.siard?" })
    .getByRole("button", { name: edit.overwrite.confirm })
    .click();
}

test("edit, Save with Overwrite, then reopen and see the value", async ({
  browser,
}) => {
  const setup = await setUp(browser);
  const { page, agent, archive } = setup;
  try {
    await open(page, agent.port, archive);
    await expect(description(page)).toHaveValue(ORIGINAL);
    await description(page).fill("Saved by e2e");
    await expect(page.getByText("Changed fields: 1")).toBeVisible();

    await saveWithOverwrite(page);

    await expect(page.getByText("Changed fields: 1")).toBeHidden();
    await expect(page.getByRole("dialog")).toBeHidden();
    // no changes: Close leaves without the leave dialog
    await button(page, en.inspect.close).click();
    await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();
    await open(page, agent.port, archive);
    await expect(description(page)).toHaveValue("Saved by e2e");
  } finally {
    await tearDown(setup);
  }
});

test("Save as writes a new file and leaves the original unchanged", async ({
  browser,
}) => {
  const setup = await setUp(browser);
  const { page, agent, archive, folder } = setup;
  try {
    await open(page, agent.port, archive);
    await description(page).fill("Saved as by e2e");

    await button(page, edit.saveAs).click();
    const chooser = page.getByRole("dialog", {
      name: en.fileChooser.titleSave,
    });
    const path = chooser.getByLabel(en.fileChooser.path);
    await path.fill(folder);
    await path.press("Enter");
    await chooser.getByLabel(en.fileChooser.name).fill("copy");
    await chooser.getByRole("button", { name: en.fileChooser.save }).click();

    // the page shows the new archive, without changes
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(description(page)).toHaveValue("Saved as by e2e");
    await expect(page.getByText(/^Changed fields/)).toBeHidden();
    // the tree's title names the new file (edit-metadata-page-navigation)
    await expect(
      page.getByRole("navigation", { name: "copy.siard" }),
    ).toBeVisible();
    expect(existsSync(join(folder, "copy.siard")), "copy.siard").toBe(true);
    expect(existsSync(join(folder, "copy.siard.part")), "no .part").toBe(false);
    expect(readFileSync(archive).equals(readFileSync(SAMPLE))).toBe(true);
  } finally {
    await tearDown(setup);
  }
});

test("Close with changes and Discard leaves the file unchanged", async ({
  browser,
}) => {
  const setup = await setUp(browser);
  const { page, agent, archive } = setup;
  try {
    await open(page, agent.port, archive);
    await description(page).fill("Discarded by e2e");

    await button(page, en.inspect.close).click();
    const dialog = page.getByRole("dialog", { name: en.inspect.leave.title });
    await dialog.getByRole("button", { name: edit.discard }).click();

    await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();
    expect(readFileSync(archive).equals(readFileSync(SAMPLE))).toBe(true);
  } finally {
    await tearDown(setup);
  }
});

// --- change edit-metadata-page-navigation: the browser's back, reload, and leaving in another tab

test("back with changes asks; Stay keeps the page, Discard goes back and leaves the file unchanged", async ({
  browser,
}) => {
  const setup = await setUp(browser);
  const { page, agent, archive } = setup;
  try {
    await open(page, agent.port, archive);
    const archiveUrl = page.url();
    await description(page).fill("Discarded by e2e");

    await page.goBack();
    const dialog = page.getByRole("dialog", { name: en.inspect.leave.title });
    await dialog.getByRole("button", { name: en.inspect.leave.stay }).click();
    await expect(dialog).toBeHidden();
    expect(page.url()).toBe(archiveUrl);
    await expect(description(page)).toHaveValue("Discarded by e2e");

    await page.goBack();
    await dialog.getByRole("button", { name: edit.discard }).click();

    await expect(page).toHaveURL(/\/open$/);
    expect(readFileSync(archive).equals(readFileSync(SAMPLE))).toBe(true);
  } finally {
    await tearDown(setup);
  }
});

test("a reload without changes shows the archive again", async ({
  browser,
}) => {
  const setup = await setUp(browser);
  const { page, agent, archive } = setup;
  try {
    await open(page, agent.port, archive);
    await expect(description(page)).toHaveValue(ORIGINAL);

    await page.reload();

    await expect(description(page)).toHaveValue(ORIGINAL);
  } finally {
    await tearDown(setup);
  }
});

test("leaving in another tab closes the archive; this tab lists its change and leaves without asking", async ({
  browser,
}) => {
  const setup = await setUp(browser);
  const { page, context, agent, archive } = setup;
  try {
    await open(page, agent.port, archive);
    const other = await context.newPage();
    await other.goto(page.url());
    await description(other).fill("Kept for copying");

    // tab A has no changes: back leaves without a dialog and closes the archive
    await page.bringToFront();
    await page.goBack();
    await expect(page).toHaveURL(/\/open$/);
    await expect(
      page.getByRole("dialog", { name: en.inspect.leave.title }),
    ).toHaveCount(0);

    // tab B notices when it gets the focus again. Headless Chromium sends no focus or visibility event on
    // bringToFront, so the test sends the one the app listens to, until A's close has gone out
    await other.bringToFront();
    await expect(async () => {
      // a string: the e2e code is type-checked without the browser's types
      await other.evaluate(
        'window.dispatchEvent(new Event("visibilitychange"))',
      );
      await expect(other.getByText(edit.lost.notOpen)).toBeVisible({
        timeout: 500,
      });
    }).toPass();
    await expect(other.getByLabel(edit.lost.changes)).toContainText(
      "Kept for copying",
    );
    const archiveUrl = other.url();
    await other.goBack();
    await expect(
      other.getByRole("dialog", { name: en.inspect.leave.title }),
    ).toHaveCount(0);
    expect(other.url()).not.toBe(archiveUrl);
  } finally {
    await tearDown(setup);
  }
});

test("a save after another tab saved the same file shows the conflict dialog", async ({
  browser,
}) => {
  const setup = await setUp(browser);
  const { page, agent, archive, context } = setup;
  try {
    await open(page, agent.port, archive);
    const other = await context.newPage();
    await open(other, agent.port, archive);
    await description(page).fill("Tab A");
    await description(other).fill("Tab B");

    await saveWithOverwrite(page);
    await expect(page.getByText("Changed fields: 1")).toBeHidden();
    await saveWithOverwrite(other);

    await expect(
      other.getByRole("dialog", { name: edit.conflict.title }),
    ).toBeVisible();
    // the dialog hides the page from the accessibility tree; the draft keeps its text
    await expect(
      other.getByRole("textbox", {
        name: DESCRIPTION,
        exact: true,
        includeHidden: true,
      }),
    ).toHaveValue("Tab B");
  } finally {
    await tearDown(setup);
  }
});

test("a SIARD 1.0 archive is shown read-only with a note", async ({
  browser,
}) => {
  const setup = await setUp(browser);
  const { page, agent } = setup;
  try {
    await open(page, agent.port, SQL1999);

    await expect(page.getByText(edit.siard10)).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(0);
  } finally {
    await tearDown(setup);
  }
});

test("a long file name wraps in the tree's title at 360 px", async ({
  browser,
}) => {
  const width = 360;
  const setup = await setUp(browser, width);
  const { page, agent, folder } = setup;
  const name = `${"customs-declarations-of-the-federal-office-".padEnd(74, "x")}.siard`;
  expect(name).toHaveLength(80);
  const archive = join(folder, name);
  copyFileSync(SAMPLE, archive);
  try {
    await open(page, agent.port, archive);

    const title = page
      .getByRole("navigation", { name })
      .getByText(name, { exact: true });
    await expect(title).toBeVisible();
    const box = (await title.boundingBox())!;
    expect(box.x, "left").toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, "right").toBeLessThanOrEqual(width);
    // the top node, in the same text size, takes one line
    const line = (await page
      .getByRole("link", { name: "Sample Database" })
      .boundingBox())!;
    expect(box.height, "wrapped over several lines").toBeGreaterThan(
      1.5 * line.height,
    );
    expect(
      await page.locator("html").evaluate((element) => element.scrollWidth),
      "scroll width",
    ).toBeLessThanOrEqual(width);
  } finally {
    await tearDown(setup);
  }
});

test("the action bar fits a 360 px wide window", async ({ browser }) => {
  const width = 360;
  const setup = await setUp(browser, width);
  const { page, agent, archive } = setup;
  try {
    await open(page, agent.port, archive);
    await description(page).fill("Narrow");

    await expect(page.getByText("Changed fields: 1")).toBeVisible();
    for (const name of [
      en.inspect.close,
      edit.discard,
      edit.saveAs,
      edit.save,
    ]) {
      const box = await button(page, name).boundingBox();
      expect(box, name).not.toBeNull();
      expect(box!.x, `${name} left`).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, `${name} right`).toBeLessThanOrEqual(width);
    }
    expect(
      await page.locator("html").evaluate((element) => element.scrollWidth),
      "scroll width",
    ).toBeLessThanOrEqual(width);
  } finally {
    await tearDown(setup);
  }
});
