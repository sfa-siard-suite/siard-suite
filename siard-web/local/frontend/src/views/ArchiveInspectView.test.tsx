import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test } from "vitest";
import { i18n } from "@siard-web/shared";
import en from "@siard-web/shared/i18n/en.json";
import { renderAt } from "../test/render";
import {
  ARCHIVE_PATH,
  chooserRoutes,
  HOME,
  type Routes,
  stubRoutes,
} from "../test/routes";

// Spec requirement "Inspect workflow" of local-web-archive-inspection

const ARCHIVE_ID = "a1";
const archiveRoutes: Routes = {
  [`GET /api/archives/${ARCHIVE_ID}`]: [
    200,
    {
      dbName: "Sample Database",
      schemas: [{ index: 0, name: "SampleSchema" }],
    },
  ],
  [`GET /api/archives/${ARCHIVE_ID}/schemas/0`]: [
    200,
    {
      index: 0,
      name: "SampleSchema",
      tables: [{ index: 0, name: "TSIMPLE", rows: 4, columnCount: 25 }],
      views: [],
      types: [],
      routines: [],
    },
  ],
  [`DELETE /api/archives/${ARCHIVE_ID}`]: [204],
};

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

/** Opens the archive through the open page: Choose file, double-click db.siard in the chooser. */
async function openThroughOpenPage() {
  renderAt("/open");
  fireEvent.click(screen.getByRole("button", { name: en.open.chooseFile }));
  const listing = await screen.findByRole("list", { name: HOME });
  fireEvent.doubleClick(within(listing).getByText("db.siard"));
}

test("inspect an archive and close it", async () => {
  const requests = stubRoutes({
    ...chooserRoutes,
    "POST /api/archive-files": [201, { archiveId: ARCHIVE_ID }],
    ...archiveRoutes,
  });

  await openThroughOpenPage();

  // the tree starts with the database, which links to the archive's start page
  expect(
    await screen.findByRole("link", { name: "Sample Database" }),
  ).toHaveAttribute("href", `/archives/${ARCHIVE_ID}`);
  // the route is /archives/a1: the browser's links are relative to it
  // the schemas sit in their collapsed group; its tables start expanded, as in the desktop
  fireEvent.click(
    await screen.findByRole("button", { name: "Show or hide Schemas (1)" }),
  );
  expect(await screen.findByRole("link", { name: "TSIMPLE" })).toHaveAttribute(
    "href",
    `/archives/${ARCHIVE_ID}/schemas/0/tables/0`,
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: en.inspect.close }));

  expect(
    await screen.findByRole("region", { name: "SIARD" }),
  ).toBeInTheDocument();
  expect(
    requests
      .filter((request) => request.method === "DELETE")
      .map((request) => request.url.pathname),
  ).toEqual([`/api/archives/${ARCHIVE_ID}`]);
});

test.each([
  [422, en.inspect.cannotOpen],
  [429, en.inspect.tooMany],
  [500, en.inspect.openFailed],
])(
  "a %i answer to opening shows an error on the open page",
  async (status, text) => {
    stubRoutes({
      ...chooserRoutes,
      "POST /api/archive-files": [status, { status }],
    });

    await openThroughOpenPage();

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: en.open.title }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  },
);

test("the archive page has the desktop's title and hint", async () => {
  stubRoutes(archiveRoutes);
  renderAt(`/archives/${ARCHIVE_ID}`);

  expect(
    await screen.findByRole("heading", { level: 1, name: en.inspect.title }),
  ).toBeInTheDocument();
  expect(screen.getByText(en.inspect.text)).toBeInTheDocument();
});

test("an archive that is no longer open shows a message with a link back", async () => {
  stubRoutes({});

  renderAt(`/archives/${ARCHIVE_ID}`);

  expect(await screen.findByText(en.archive.notOpen)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: en.inspect.close })).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: en.inspect.backToStart }));
  expect(
    await screen.findByRole("region", { name: "SIARD" }),
  ).toBeInTheDocument();
});

test("without a session the archive page shows the session warning and nothing else", async () => {
  const requests = stubRoutes({
    [`GET /api/archives/${ARCHIVE_ID}`]: [401, { status: 401 }],
  });

  renderAt(`/archives/${ARCHIVE_ID}`);

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: en.inspect.close })).toBeNull();
  expect(screen.queryByText("Sample Database")).toBeNull();
  // spec archive-metadata-editing, "Editing without a session": no input of the editable views
  expect(screen.queryByRole("textbox")).toBeNull();
  for (const request of requests) {
    expect(request.url.search).not.toContain("token");
  }
});

test("the archive's path appears only in the body of the open request", async () => {
  const requests = stubRoutes({
    ...chooserRoutes,
    "POST /api/archive-files": [201, { archiveId: ARCHIVE_ID }],
    ...archiveRoutes,
  });

  await openThroughOpenPage();
  fireEvent.click(
    await screen.findByRole("button", { name: "Show or hide Schemas (1)" }),
  );
  fireEvent.click(await screen.findByRole("link", { name: "TSIMPLE" }));
  await waitFor(() =>
    expect(
      requests.some((request) => request.url.pathname.endsWith("/tables/0")),
    ).toBe(true),
  );

  const opens = requests.filter(
    (request) => request.url.pathname === "/api/archive-files",
  );
  expect(opens).toHaveLength(1);
  expect(JSON.parse(opens[0].body)).toEqual({ path: ARCHIVE_PATH });
  for (const request of requests) {
    // the chooser lists the folder by its path; the archive's own path stays out of URLs
    expect(decodeURIComponent(request.url.href)).not.toContain("db.siard");
  }
  for (const link of screen.getAllByRole("link")) {
    expect(decodeURIComponent(link.getAttribute("href") ?? "")).not.toContain(
      "db.siard",
    );
  }
});
