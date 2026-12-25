import { type Browser, expect, type Page, test } from "@playwright/test";
import de from "@siard-web/shared/i18n/de.json" with { type: "json" };
import en from "@siard-web/shared/i18n/en.json" with { type: "json" };
import fr from "@siard-web/shared/i18n/fr.json" with { type: "json" };
import it from "@siard-web/shared/i18n/it.json" with { type: "json" };
import { startAgent } from "./agent";
import { openSample } from "./sample";

// Spec scenario "Narrow viewport" of local-web-archive-wizard: the step indicator and the
// action bar stay reachable at 360 by 800 CSS pixels without horizontal page scrolling. Also
// spec scenario "Narrow loading page" of local-web-database-preview, with a faked stream.

const WIDTH = 360;

test(`archive wizard frame at ${WIDTH}px`, async ({ browser }) => {
  const agent = await startAgent(10);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width: WIDTH, height: 800 },
  });
  try {
    const page = await context.newPage();
    await page.goto(agent.launchUrl);
    await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();
    const origin = `http://127.0.0.1:${agent.port}`;
    // a preview that stays loading at 40 %, without a database
    await page.route("**/api/database-previews/p1/events", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: 'event: state\ndata: {"state":"loading","percent":40}\n\n',
      }),
    );

    for (const path of [
      "/archive",
      "/archive/connection?dbms=postgresql",
      "/archive/preview/p1",
    ]) {
      await page.goto(`${origin}${path}`);
      const stepper = page.getByTestId("archive-stepper");
      await expect(stepper).toContainText(en.archiveWizard.selectConnection);
      await expect(stepper).toContainText(en.archiveWizard.connectionDetails);
      await expect(stepper).toContainText(en.archiveWizard.preview);
      if (path.startsWith("/archive/preview")) {
        const progress = page.getByRole("progressbar", {
          name: en.databasePreview.progress,
        });
        await expect(progress).toHaveAttribute("aria-valuenow", "40");
        await progress.scrollIntoViewIfNeeded();
        await expect(progress).toBeInViewport();
      } else {
        // measure the final layout: loaded lists or the form push the bar further down
        await expect(page.getByRole("progressbar")).toHaveCount(0);
      }
      if (path.startsWith("/archive/connection")) {
        await expect(
          page
            .getByTestId("wizard-actions")
            .getByRole("button", { name: en.connections.connect }),
        ).toBeVisible();
      }
      await page
        .locator("html")
        .evaluate((element) =>
          element.ownerDocument.fonts.ready.then(() => undefined),
        );

      for (const button of await page
        .getByTestId("wizard-actions")
        .getByRole("button")
        .all()) {
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeInViewport();
      }
      await stepper.scrollIntoViewIfNeeded();
      await expect(stepper).toBeInViewport();
      expect(
        await page.locator("html").evaluate((element) => element.scrollWidth),
        `scroll width on ${path}`,
      ).toBeLessThanOrEqual(WIDTH);
    }
  } finally {
    await context.close();
    agent.stop();
  }
});

// Spec scenario "Desktop field arrangement" of local-web-connections: at 1280 by 800 CSS
// pixels server and a compact port share the upper-left half, database name is upper right,
// username and password follow below them, and options, the JDBC URL and the connection name
// span the form.

test("connection details field arrangement at 1280px", async ({ browser }) => {
  const agent = await startAgent(10);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width: 1280, height: 800 },
  });
  try {
    const page = await context.newPage();
    await page.goto(agent.launchUrl);
    await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();
    await page.goto(
      `http://127.0.0.1:${agent.port}/archive/connection?dbms=postgresql`,
    );
    await expect(page.getByLabel(/^Host/)).toBeVisible();

    const box = async (label: RegExp) => {
      const found = await page.getByLabel(label).boundingBox();
      expect(found, `bounding box of ${label}`).not.toBeNull();
      return found!;
    };
    const host = await box(/^Host/);
    const port = await box(/^Port/);
    const dbName = await box(/^Database/);
    const user = await box(/^User/);
    const password = await box(/^Password/);
    const options = await box(/^Options/);
    const jdbcUrl = await box(/^JDBC URL/);
    const name = await box(/^Connection name/);
    const near = (a: number, b: number) => Math.abs(a - b) <= 1;

    // first row: server, compact port, database name
    expect(near(host.y, port.y) && near(host.y, dbName.y)).toBe(true);
    expect(port.x).toBeGreaterThan(host.x + host.width);
    expect(port.width).toBeLessThan(host.width);
    expect(dbName.x).toBeGreaterThan(port.x + port.width);
    // second row: username below server, password below database name
    expect(user.y).toBeGreaterThan(host.y + host.height);
    expect(near(user.x, host.x)).toBe(true);
    expect(near(password.y, user.y)).toBe(true);
    expect(near(password.x, dbName.x)).toBe(true);
    // additional fields, the JDBC URL, then the connection name last, all spanning the form
    expect(options.y).toBeGreaterThan(user.y + user.height);
    expect(jdbcUrl.y).toBeGreaterThan(options.y + options.height);
    expect(name.y).toBeGreaterThan(jdbcUrl.y + jdbcUrl.height);
    for (const wide of [options, jdbcUrl, name]) {
      expect(near(wide.x, host.x)).toBe(true);
      expect(near(wide.x + wide.width, dbName.x + dbName.width)).toBe(true);
    }
    await expect(page.getByLabel(/database system/i)).toHaveCount(0);
    await expect(page.getByRole("checkbox")).toHaveCount(0);
  } finally {
    await context.close();
    agent.stop();
  }
});

// Spec scenario "Narrow form stacks without overflow" of local-web-connections: at 360 by 800
// CSS pixels the inputs stack in form order, including the JDBC URL, without horizontal scrolling.

test(`connection details inputs stack at ${WIDTH}px`, async ({ browser }) => {
  const agent = await startAgent(10);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width: WIDTH, height: 800 },
  });
  try {
    const page = await context.newPage();
    await page.goto(agent.launchUrl);
    await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();
    await page.goto(
      `http://127.0.0.1:${agent.port}/archive/connection?dbms=postgresql`,
    );
    await expect(page.getByLabel(/^Host/)).toBeVisible();

    let previousBottom = -Infinity;
    for (const label of [
      /^Host/,
      /^Port/,
      /^Database/,
      /^User/,
      /^Password/,
      /^Options/,
      /^JDBC URL/,
      /^Connection name/,
    ]) {
      const input = page.getByLabel(label);
      await input.scrollIntoViewIfNeeded();
      await expect(input).toBeInViewport();
      const found = await input.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const view = element.ownerDocument.defaultView!;
        return { top: rect.top + view.scrollY, height: rect.height };
      });
      expect(found.top, `${label} below the previous input`).toBeGreaterThan(
        previousBottom,
      );
      previousBottom = found.top + found.height;
    }
    expect(
      await page.locator("html").evaluate((element) => element.scrollWidth),
    ).toBeLessThanOrEqual(WIDTH);
  } finally {
    await context.close();
    agent.stop();
  }
});

// Spec scenario "Wizard steps share a content width" of local-web-connections: picker and
// details use the same centered container of at most 960 CSS pixels, their headings share a
// left edge, and the container shrinks to the available width on narrow screens.

for (const width of [1280, 360]) {
  test(`wizard steps share a content width at ${width}px`, async ({
    browser,
  }) => {
    const agent = await startAgent(10);
    const context = await browser.newContext({
      locale: "en",
      viewport: { width, height: 800 },
    });
    try {
      const page = await context.newPage();
      await page.goto(agent.launchUrl);
      await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();
      const origin = `http://127.0.0.1:${agent.port}`;

      type Container = {
        width: number;
        leftGap: number;
        rightGap: number;
        available: number;
      };
      const measured: { headingX: number; container: Container }[] = [];
      for (const [path, title] of [
        ["/archive", en.archive.title],
        ["/archive/connection?dbms=postgresql", en.connections.newTitle],
      ]) {
        await page.goto(`${origin}${path}`);
        const heading = page.getByRole("heading", {
          level: 1,
          name: new RegExp(`^${title}`),
        });
        await expect(heading).toBeVisible();
        await expect(page.getByRole("progressbar")).toHaveCount(0);
        measured.push(
          await heading.evaluate((element) => {
            const view = element.ownerDocument.defaultView!;
            const styleOf = (target: typeof element) =>
              view.getComputedStyle(target);
            let container: typeof element | null = element;
            while (container && styleOf(container).maxWidth !== "960px") {
              container = container.parentElement;
            }
            if (!container) {
              throw new Error("no 960px wizard container around the heading");
            }
            const parent = container.parentElement!.getBoundingClientRect();
            const box = container.getBoundingClientRect();
            const style = styleOf(container.parentElement!);
            return {
              headingX: element.getBoundingClientRect().x,
              container: {
                width: box.width,
                // free space left and right inside the parent's content box
                leftGap: box.left - parent.left - parseFloat(style.paddingLeft),
                rightGap:
                  parent.right - parseFloat(style.paddingRight) - box.right,
                available:
                  parent.width -
                  parseFloat(style.paddingLeft) -
                  parseFloat(style.paddingRight),
              },
            };
          }),
        );
      }

      const [picker, details] = measured;
      expect(Math.abs(picker.headingX - details.headingX)).toBeLessThanOrEqual(
        1,
      );
      for (const { container: box } of measured) {
        expect(box.width).toBeLessThanOrEqual(960);
        if (box.available >= 960) {
          expect(Math.abs(box.width - 960)).toBeLessThanOrEqual(1);
          expect(Math.abs(box.leftGap - box.rightGap)).toBeLessThanOrEqual(1);
        } else {
          expect(Math.abs(box.width - box.available)).toBeLessThanOrEqual(1);
        }
      }
      if (width < 960) {
        // DBMS choices wrap inside the narrow container
        await page.goto(`${origin}/archive`);
        for (const name of ["PostgreSQL", "DB/2"]) {
          const choice = page.getByRole("button", { name });
          await choice.scrollIntoViewIfNeeded();
          const box = (await choice.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(width);
        }
      }
    } finally {
      await context.close();
      agent.stop();
    }
  });
}

// The preview step gives only its archive browser the whole window width: with a faked stream
// that stays loading, the progress bar keeps the form steps' centered 960 px width (above) and
// the wizard frame the page width of the other steps.
test("preview progress keeps the form width at 1600px", async ({ browser }) => {
  const agent = await startAgent(10);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width: 1600, height: 800 },
  });
  try {
    const page = await context.newPage();
    await page.goto(agent.launchUrl);
    await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();
    await page.route("**/api/database-previews/p1/events", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: 'event: state\ndata: {"state":"loading","percent":40}\n\n',
      }),
    );
    await page.goto(`http://127.0.0.1:${agent.port}/archive/preview/p1`);

    const progress = page.getByRole("progressbar", {
      name: en.databasePreview.progress,
    });
    await expect(progress).toHaveAttribute("aria-valuenow", "40");
    const box = (await progress.boundingBox())!;
    expect(Math.abs(box.width - 960)).toBeLessThanOrEqual(1);
    // centered like the form steps; clientWidth leaves out a scrollbar
    const pageWidth = await page
      .locator("html")
      .evaluate((element) => element.clientWidth);
    expect(Math.abs(box.x + box.width / 2 - pageWidth / 2)).toBeLessThanOrEqual(
      1,
    );
    // the page's lg cap (1200 px with its padding), as on the connection step
    const stepper = (await page.getByTestId("archive-stepper").boundingBox())!;
    expect(stepper.width).toBeLessThanOrEqual(1200);
  } finally {
    await context.close();
    agent.stop();
  }
});

// Once ready, the archive browser takes the whole window, wider than the other wizard pages: the
// faked stream's "ready" event names an archive the agent already has open (sample.siard).
test("preview browser uses the whole width at 1600px", async ({ browser }) => {
  const agent = await startAgent(10);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width: 1600, height: 800 },
  });
  try {
    const page = await context.newPage();
    await openSample(page, agent.launchUrl);
    await openReadyPreview(page, agent.port);
    // wider than the lg cap (1200 px) of the other steps: only the page padding is left
    const stepper = (await page.getByTestId("archive-stepper").boundingBox())!;
    expect(stepper.width).toBeGreaterThan(1500);
    // structure and buttons are one card that fits the window, as on the archive page
    const card = (await page.getByTestId("wizard-step").boundingBox())!;
    expect(card.width).toBeGreaterThan(1500);
    expect((await actionBar(page)).width).toBe(Math.round(card.width));
    for (const button of await page
      .getByTestId("wizard-actions")
      .getByRole("button")
      .all()) {
      await expect(button).toBeInViewport({ ratio: 1 });
    }
    // on the forms the buttons line up with the fields
    for (const path of ["connection?dbms=postgresql", "metadata/p1"]) {
      await page.goto(`http://127.0.0.1:${agent.port}/archive/${path}`);
      await expect(
        page.getByRole("textbox").first(),
        `form on ${path}`,
      ).toBeVisible();
      expect(await actionBar(page), path).toEqual({
        width: 960,
        centered: true,
      });
    }
  } finally {
    await context.close();
    agent.stop();
  }
});

// Spec scenario "Narrow viewport" of local-web-archive-wizard for a ready preview, whose structure and
// buttons are one card.
test(`preview browser at ${WIDTH}px`, async ({ browser }) => {
  const agent = await startAgent(10);
  const context = await browser.newContext({
    locale: "en",
    viewport: { width: WIDTH, height: 800 },
  });
  try {
    const page = await context.newPage();
    await openSample(page, agent.launchUrl);
    await openReadyPreview(page, agent.port);

    const actions = page.getByTestId("wizard-actions").getByRole("button");
    await expect(actions).toHaveText([
      en.archiveWizard.back,
      en.button.cancel,
      en.button.next,
    ]);
    const stepper = page.getByTestId("archive-stepper");
    for (const element of [...(await actions.all()), stepper]) {
      await element.scrollIntoViewIfNeeded();
      await expect(element).toBeInViewport({ ratio: 1 });
    }
    expect(
      await page.locator("html").evaluate((element) => element.scrollWidth),
    ).toBeLessThanOrEqual(WIDTH);
  } finally {
    await context.close();
    agent.stop();
  }
});

/** Opens a ready preview whose archive is the open sample.siard: the preview's stream is faked. */
async function openReadyPreview(page: Page, port: number) {
  const archiveId = new URL(page.url()).pathname.split("/")[2];
  await page.route("**/api/database-previews/p1/events", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: `event: state\ndata: {"state":"ready","archiveId":"${archiveId}"}\n\n`,
    }),
  );
  await page.goto(`http://127.0.0.1:${port}/archive/preview/p1`);
  await expect(page.getByRole("navigation")).toBeVisible();
}

/** The action bar's width, and whether it is centered in the page. */
async function actionBar(page: Page) {
  const box = (await page.getByTestId("wizard-actions").boundingBox())!;
  // clientWidth leaves out a scrollbar
  const pageWidth = await page
    .locator("html")
    .evaluate((element) => element.clientWidth);
  return {
    width: Math.round(box.width),
    centered: Math.abs(box.x + box.width / 2 - pageWidth / 2) <= 1,
  };
}

/**
 * Runs `check` on the metadata page of a ready preview, without a database: the preview's stream and
 * its archive are faked.
 */
async function onMetadataPage(
  browser: Browser,
  { width, locale = "en" }: { width: number; locale?: string },
  check: (page: Page) => Promise<void>,
) {
  const agent = await startAgent(10);
  const context = await browser.newContext({
    locale,
    viewport: { width, height: 800 },
  });
  try {
    const page = await context.newPage();
    await page.goto(agent.launchUrl);
    await expect(page.getByRole("region", { name: "SIARD" })).toBeVisible();
    await page.route("**/api/database-previews/p1/events", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: 'event: state\ndata: {"state":"ready","archiveId":"a1"}\n\n',
      }),
    );
    await page.route("**/api/archives/a1", (route) =>
      route.fulfill({
        json: {
          dbName: "customers_db",
          dataOwner: "(...)",
          dataOriginTimespan: "(...)",
          schemas: [],
        },
      }),
    );
    await page.goto(`http://127.0.0.1:${agent.port}/archive/metadata/p1`);
    await expect(page.getByRole("checkbox")).toHaveCount(2);
    await page
      .locator("html")
      .evaluate((element) =>
        element.ownerDocument.fonts.ready.then(() => undefined),
      );
    await check(page);
  } finally {
    await context.close();
    agent.stop();
  }
}

// Spec scenarios "Narrow metadata page" of local-web-archive-metadata-step and "Narrow viewport" of
// local-web-archive-wizard, in every language: the four step titles and the two actions are the
// widest there.
for (const [locale, messages] of Object.entries({ de, fr, it, en })) {
  test(`metadata page at ${WIDTH}px in ${locale}`, async ({ browser }) => {
    await onMetadataPage(browser, { width: WIDTH, locale }, async (page) => {
      const stepper = page.getByTestId("archive-stepper");
      await expect(stepper).toContainText(messages.archiveWizard.metadata);
      // with the texts and the button of a separate folder for large objects
      await page
        .getByRole("checkbox", {
          name: messages.archiveMetadata.storeLobsExternally,
        })
        .check();
      const otherFolder = page.getByRole("button", {
        name: messages.archiveMetadata.chooseOtherFolder,
      });
      await otherFolder.scrollIntoViewIfNeeded();
      await expect(otherFolder).toBeInViewport({ ratio: 1 });

      // one column: the frames share a left edge, each below the one before
      const boxes = await page
        .locator(".MuiOutlinedInput-root")
        .evaluateAll((fields) =>
          fields.map((field) => {
            const { left, top, bottom } = field.getBoundingClientRect();
            return { left, top, bottom };
          }),
        );
      expect(boxes).toHaveLength(6);
      boxes.slice(1).forEach((box, index) => {
        expect(Math.abs(box.left - boxes[0].left)).toBeLessThanOrEqual(1);
        expect(box.top).toBeGreaterThan(boxes[index].bottom);
      });

      const actions = page.getByTestId("wizard-actions").getByRole("button");
      await expect(actions).toHaveText([
        messages.archiveWizard.back,
        messages.button.cancel,
        messages.archiveMetadata.saveMetadataOnly,
        messages.archiveMetadata.archiveDatabase,
      ]);
      for (const button of await actions.all()) {
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeInViewport({ ratio: 1 });
      }
      await stepper.scrollIntoViewIfNeeded();
      await expect(stepper).toBeInViewport();
      expect(
        await page.locator("html").evaluate((element) => element.scrollWidth),
      ).toBeLessThanOrEqual(WIDTH);
    });
  });
}

// The form steps' centered 960 px, with two columns (add-archive-metadata-step design D6), and spec
// scenarios "Field backgrounds" and "Mandatory field in error keeps its background".
test("metadata page columns and field backgrounds at 1600px", async ({
  browser,
}) => {
  await onMetadataPage(browser, { width: 1600 }, async (page) => {
    const texts = en.archiveMetadata;
    // the framed field around the input: it has the background
    const frame = (label: string) =>
      page
        .locator(".MuiOutlinedInput-root")
        .filter({ has: page.getByRole("textbox", { name: label }) });

    const left = (await frame(texts.dbName).boundingBox())!;
    const right = (await frame(texts.archiver).boundingBox())!;
    expect(Math.abs(left.y - right.y)).toBeLessThanOrEqual(1);
    expect(right.x).toBeGreaterThan(left.x + left.width);
    expect(Math.abs(right.x + right.width - left.x - 960)).toBeLessThanOrEqual(
      1,
    );

    const white = "rgb(255, 255, 255)";
    await expect(frame(texts.dbName)).toHaveCSS(
      "background-color",
      "rgb(245, 247, 250)",
    );
    for (const label of [
      texts.description,
      texts.dataOwner,
      texts.dataOriginTimespan,
      texts.archiver,
      texts.archiverContact,
    ]) {
      await expect(frame(label), label).toHaveCSS("background-color", white);
    }

    // the button is on the line of the text it belongs to
    await page
      .getByRole("checkbox", { name: texts.storeLobsExternally })
      .check();
    const place = (await page
      .getByText(texts.lobFolderNextToArchive)
      .boundingBox())!;
    const choose = (await page
      .getByRole("button", { name: texts.chooseOtherFolder })
      .boundingBox())!;
    expect(choose.x).toBeGreaterThan(place.x + place.width);
    expect(
      Math.abs(choose.y + choose.height / 2 - (place.y + place.height / 2)),
    ).toBeLessThanOrEqual(1);

    const dataOwner = page.getByRole("textbox", { name: texts.dataOwner });
    await dataOwner.focus();
    await dataOwner.blur();
    await expect(page.getByText(en.archive.edit.mandatory)).toBeVisible();
    await expect(frame(texts.dataOwner)).toHaveCSS("background-color", white);
  });
});
