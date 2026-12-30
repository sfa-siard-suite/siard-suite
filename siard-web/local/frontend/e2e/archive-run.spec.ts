import { type Browser, expect, type Page, test } from "@playwright/test";
import de from "@siard-web/shared/i18n/de.json" with { type: "json" };
import en from "@siard-web/shared/i18n/en.json" with { type: "json" };
import fr from "@siard-web/shared/i18n/fr.json" with { type: "json" };
import it from "@siard-web/shared/i18n/it.json" with { type: "json" };
import { startAgent } from "./agent";

// The run page and the header's chip (add-archive-run), without a database: the test answers the run's requests and
// the window's events.

const WIDTH = 360;
const LANGUAGES = Object.entries({ de, fr, it, en });
const DB_NAME = "customers_".padEnd(60, "x");
const TABLE = "orders_".padEnd(60, "y");

const RUNNING = {
  state: "running",
  phase: "records",
  percent: 58,
  schema: "public",
  table: TABLE,
  tablesDone: 3,
  tablesTotal: 12,
  cancelling: false,
};

const run = {
  runId: "r1",
  previewId: "p1",
  dbName: DB_NAME,
  kind: "full",
  requestedPath: "/data/customers.siard",
  path: "/data/customers.siard",
  metadata: { dataOwner: "City archive", dataOriginTimespan: "1998-2020" },
  storeLobsExternally: true,
  viewsAsTables: false,
  seen: false,
  state: RUNNING as object,
  tables: [] as object[],
};

const done = {
  ...run,
  // saved under another name, with a folder: the most a result shows
  path: "/data/customers_2.siard",
  writtenLobFolder: "/data/customers_2_lobs",
  state: { state: "done", records: 12345 },
  tables: [
    { schema: "public", table: "customer", records: 1200 },
    { schema: "public", table: TABLE, records: 11145 },
  ],
};

const failed = {
  ...run,
  state: {
    state: "failed",
    problem: "connection-lost",
    schema: "public",
    table: TABLE,
  },
};

/** Opens `path` in an app whose agent has the given run; `change` replaces the run while the page is shown. */
async function onPage(
  browser: Browser,
  {
    path,
    width,
    locale = "en",
    first = run,
  }: { path: string; width: number; locale?: string; first?: typeof run },
  check: (page: Page, change: (next: typeof run) => void) => Promise<void>,
) {
  // the faked event stream does not count as a window, so the agent must not exit during the test
  const agent = await startAgent(120);
  const context = await browser.newContext({
    locale,
    viewport: { width, height: 800 },
  });
  let current = first;
  try {
    const page = await context.newPage();
    await page.route("**/api/events", (route) => {
      const { runId, dbName, kind, path, seen, state } = current;
      const event = {
        type: "archiveRun",
        run: { runId, dbName, kind, path, seen, state },
      };
      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        // This stream ends at once, so the browser reconnects every 200 ms. That is only how the test changes the run:
        // the real agent keeps one stream open and sends each change on it
        body: `retry: 200\ndata: {"type":"connected"}\n\ndata: ${JSON.stringify(event)}\n\n`,
      });
    });
    await page.route("**/api/archive-runs/r1", (route) =>
      route.fulfill({ json: current }),
    );
    await page.route("**/api/archive-runs/r1/seen", (route) =>
      route.fulfill({ status: 204 }),
    );
    await page.goto(agent.launchUrl);
    await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();
    await page.goto(`http://127.0.0.1:${agent.port}${path}`);
    await page
      .locator("html")
      .evaluate((element) =>
        element.ownerDocument.fonts.ready.then(() => undefined),
      );
    await check(page, (next) => (current = next));
  } finally {
    await context.close();
    agent.stop();
  }
}

/** The step indicator can be reached and names the run's step. */
async function expectStepper(page: Page, title: string) {
  const stepper = page.getByTestId("archive-stepper");
  await expect(stepper).toContainText(title);
  await stepper.scrollIntoViewIfNeeded();
  await expect(stepper).toBeInViewport({ ratio: 0.99 });
}

/** No horizontal page scrolling. */
async function expectFits(page: Page) {
  expect(
    await page.locator("html").evaluate((element) => element.scrollWidth),
  ).toBeLessThanOrEqual(WIDTH);
}

for (const [locale, messages] of LANGUAGES) {
  // Spec scenario "Narrow run page" of local-web-archive-run and, for the run's page, "Narrow viewport" of
  // local-web-archive-wizard
  test(`run page at ${WIDTH}px in ${locale}`, async ({ browser }) => {
    const texts = messages.archiveRun;
    await onPage(
      browser,
      { path: "/archive/run/r1", width: WIDTH, locale },
      async (page, change) => {
        const expectReachable = async (names: string[]) => {
          const step = page.getByTestId("wizard-step");
          for (const name of names) {
            const buttons = step.getByRole("button", { name, exact: true });
            await expect(buttons.first()).toBeVisible();
            // a result with a folder for large objects has "Show in file browser" twice
            for (const button of await buttons.all()) {
              await button.scrollIntoViewIfNeeded();
              await expect(button).toBeInViewport({ ratio: 0.99 });
            }
          }
          await expectStepper(page, messages.archiveWizard.run);
          await expectFits(page);
        };

        await expect(page.getByText(TABLE)).toBeVisible();
        await expect(page.getByText("58 %")).toBeVisible();
        await expectReachable([messages.button.cancel]);

        change(done);
        await expect(
          page.getByRole("heading", { name: texts.done }),
        ).toBeVisible();
        await expect(page.getByText("/data/customers_2_lobs")).toBeVisible();
        await expectReachable([
          messages.fileChooser.reveal,
          messages.open.home,
          texts.open,
        ]);
      },
    );
  });

  // "every action is reachable" of the same scenario, for a failure
  test(`failed run at ${WIDTH}px in ${locale}`, async ({ browser }) => {
    await onPage(
      browser,
      { path: "/archive/run/r1", width: WIDTH, locale, first: failed },
      async (page) => {
        const texts = messages.archiveRun;
        await expect(
          page.getByRole("heading", { name: texts.failed }),
        ).toBeVisible();
        for (const name of [messages.open.home, texts.backToMetadata]) {
          const button = page.getByRole("button", { name, exact: true });
          await button.scrollIntoViewIfNeeded();
          await expect(button).toBeInViewport({ ratio: 0.99 });
        }
        await expectStepper(page, messages.archiveWizard.run);
        await expectFits(page);
      },
    );
  });

  // Spec scenario "Narrow header" of local-web-archive-run
  test(`header during a run at ${WIDTH}px in ${locale}`, async ({
    browser,
  }) => {
    await onPage(
      browser,
      { path: "/", width: WIDTH, locale },
      async (page, change) => {
        const indicator = page.getByTestId("archive-run-indicator");
        const expectHeader = async () => {
          for (const element of [
            indicator,
            page.getByRole("link", { name: "SIARD Suite", exact: true }),
            page.getByRole("button", { name: messages.menu.item.language }),
            page.getByRole("button", { name: messages.menu.title }),
          ]) {
            await expect(element).toBeInViewport({ ratio: 0.99 });
          }
          await expect(
            indicator.getByRole("link", { name: DB_NAME }),
          ).toBeVisible();
          await expectFits(page);
        };
        await expect(indicator.getByText("58 %")).toBeVisible();
        await expectHeader();

        change(done);
        await expect(
          indicator.getByRole("button", {
            name: messages.archiveRun.indicator.dismiss,
          }),
        ).toBeInViewport({ ratio: 0.99 });
        await expectHeader();
      },
    );
  });
}

// the form steps' centered 960 px (add-archive-metadata-step design D6)
test("run page has the form steps' width at 1600px", async ({ browser }) => {
  await onPage(
    browser,
    { path: "/archive/run/r1", width: 1600 },
    async (page, change) => {
      const expectFormWidth = async () => {
        const box = (await page.getByTestId("wizard-step").boundingBox())!;
        // clientWidth leaves out a scrollbar
        const pageWidth = await page
          .locator("html")
          .evaluate((element) => element.clientWidth);
        expect(Math.round(box.width)).toBe(960);
        expect(
          Math.abs(box.x + box.width / 2 - pageWidth / 2),
        ).toBeLessThanOrEqual(1);
      };
      await expect(page.getByText("58 %")).toBeVisible();
      await expectFormWidth();
      change(done);
      await expect(
        page.getByRole("heading", { name: en.archiveRun.done }),
      ).toBeVisible();
      await expectFormWidth();
    },
  );
});
