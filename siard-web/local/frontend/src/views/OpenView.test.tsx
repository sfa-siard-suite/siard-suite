import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { i18n } from "@siard-web/shared";
import { jsonResponse } from "@siard-web/shared/test";
import en from "@siard-web/shared/i18n/en.json";
import { renderAt } from "../test/render";
import {
  ARCHIVE_PATH,
  chooserRoutes,
  HOME,
  type RecordedRequest,
  type Routes,
  stubRoutes,
} from "../test/routes";

// Spec requirements "Open page" and "Remove from list on the open page" of local-web-recent-files

const customers = {
  id: 2,
  path: "/data/b/customers.siard",
  fileName: "customers.siard",
  folder: "/data/b",
  openedAt: "2026-11-30T10:00:00Z",
};
const orders = {
  id: 1,
  path: "/data/a/orders.siard",
  fileName: "orders.siard",
  folder: "/data/a",
  openedAt: "2026-11-29T09:00:00Z",
};
const recentRoutes: Routes = {
  "GET /api/recent-files": [200, [customers, orders]],
};
const ARCHIVE_ID = "a1";

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

const listItems = async () =>
  within(
    await screen.findByRole("list", { name: en.open.recent }),
  ).getAllByRole("listitem");

/** Stubs fetch with a recent-files list that a DELETE answered `deleteStatus` really shortens. */
function stubRemovableList(deleteStatus: number) {
  let entries = [customers, orders];
  const requests: RecordedRequest[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      requests.push({ method: request.method, url, body: "" });
      if (request.method === "GET" && url.pathname === "/api/recent-files") {
        return jsonResponse(200, entries);
      }
      if (request.method === "DELETE") {
        if (deleteStatus !== 204) {
          return jsonResponse(deleteStatus, { status: deleteStatus });
        }
        entries = entries.filter(
          (entry) => !url.pathname.endsWith(`/${entry.id}`),
        );
        return new Response(null, { status: 204 });
      }
      return jsonResponse(404, { status: 404 });
    }),
  );
  return requests;
}

test("the page shows Choose file above the recent files, newest first", async () => {
  stubRoutes(recentRoutes);
  renderAt("/open");

  expect(
    screen.getByRole("heading", { level: 1, name: en.open.title }),
  ).toBeInTheDocument();
  const items = await listItems();
  const choose = screen.getByRole("button", { name: en.open.chooseFile });
  expect(
    choose.compareDocumentPosition(items[0]) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(items).toHaveLength(2);
  const time = new Intl.DateTimeFormat("en", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(customers.openedAt));
  expect(items[0]).toHaveTextContent("customers.siard");
  expect(items[0]).toHaveTextContent(`/data/b · ${time}`);
  expect(items[1]).toHaveTextContent("orders.siard");
  expect(items[1]).toHaveTextContent("/data/a");
});

test("selecting a row opens its archive with the path only in the POST body", async () => {
  const requests = stubRoutes({
    ...recentRoutes,
    "POST /api/archive-files": [201, { archiveId: ARCHIVE_ID }],
    [`GET /api/archives/${ARCHIVE_ID}`]: [
      200,
      { dbName: "Customers", schemas: [] },
    ],
  });
  renderAt("/open");

  fireEvent.click(
    await screen.findByRole("button", { name: /^customers\.siard/ }),
  );

  // the opened archive's browser: its tree starts with the database
  expect(
    await screen.findByRole("link", { name: "Customers" }),
  ).toBeInTheDocument();
  const posts = requests.filter((request) => request.method === "POST");
  expect(posts.map((request) => JSON.parse(request.body))).toEqual([
    { path: customers.path },
  ]);
  for (const request of requests) {
    expect(decodeURIComponent(request.url.href)).not.toContain(customers.path);
  }
});

test("a second click while the archive opens sends no second POST", async () => {
  let answer: (response: Response) => void = () => {};
  const requests: RecordedRequest[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      requests.push({ method: request.method, url, body: "" });
      if (request.method === "POST") {
        return new Promise<Response>((resolve) => (answer = resolve));
      }
      return jsonResponse(200, [customers, orders]);
    }),
  );
  renderAt("/open");

  const row = await screen.findByRole("button", { name: /^customers\.siard/ });
  fireEvent.click(row);
  await waitFor(() =>
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(1),
  );
  fireEvent.click(row);
  fireEvent.click(screen.getByRole("button", { name: /^orders\.siard/ }));

  expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
  answer(jsonResponse(500, { status: 500 }));
  expect(await screen.findByText(en.inspect.openFailed)).toBeInTheDocument();
});

test("Choose file opens the chooser in open mode offering .siard files", async () => {
  const requests = stubRoutes({ ...recentRoutes, ...chooserRoutes });
  renderAt("/open");

  fireEvent.click(screen.getByRole("button", { name: en.open.chooseFile }));

  const dialog = await screen.findByRole("dialog", {
    name: en.fileChooser.titleOpen,
  });
  expect(
    within(await within(dialog).findByRole("list", { name: HOME })).getByText(
      "db.siard",
    ),
  ).toBeInTheDocument();
  const listings = requests.filter(
    (request) => request.url.pathname === "/api/files",
  );
  expect(listings[0].url.searchParams.get("path")).toBe(HOME);
  expect(listings[0].url.searchParams.getAll("extension")).toEqual([".siard"]);
  expect(listings[0].url.searchParams.get("foldersOnly")).toBe("false");
});

test("choosing a file in the chooser opens it", async () => {
  const requests = stubRoutes({
    ...recentRoutes,
    ...chooserRoutes,
    "POST /api/archive-files": [201, { archiveId: ARCHIVE_ID }],
  });
  renderAt("/open");

  fireEvent.click(screen.getByRole("button", { name: en.open.chooseFile }));
  const listing = await screen.findByRole("list", { name: HOME });
  fireEvent.doubleClick(within(listing).getByText("db.siard"));

  await waitFor(() =>
    expect(
      screen.queryByRole("heading", { name: en.open.title }),
    ).not.toBeInTheDocument(),
  );
  expect(
    requests
      .filter((request) => request.method === "POST")
      .map((request) => JSON.parse(request.body)),
  ).toEqual([{ path: ARCHIVE_PATH }]);
});

test("cancelling the chooser stays on /open and returns focus to Choose file", async () => {
  const requests = stubRoutes({ ...recentRoutes, ...chooserRoutes });
  renderAt("/open");
  const choose = screen.getByRole("button", { name: en.open.chooseFile });
  choose.focus();

  fireEvent.click(choose);
  const dialog = await screen.findByRole("dialog", {
    name: en.fileChooser.titleOpen,
  });
  await within(dialog).findByRole("list", { name: HOME });
  fireEvent.click(
    within(dialog).getByRole("button", { name: en.fileChooser.cancel }),
  );

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(choose).toHaveFocus();
  expect(
    screen.getByRole("heading", { name: en.open.title }),
  ).toBeInTheDocument();
  expect(requests.some((request) => request.method === "POST")).toBe(false);
});

test("Choose file without a session shows the chooser's error and no entries", async () => {
  const requests = stubRoutes({
    "GET /api/recent-files": [401, { status: 401 }],
    "GET /api/files/places": [401, { status: 401 }],
  });
  renderAt("/open");

  fireEvent.click(screen.getByRole("button", { name: en.open.chooseFile }));

  const dialog = await screen.findByRole("dialog", {
    name: en.fileChooser.titleOpen,
  });
  expect(
    await within(dialog).findByText(en.session.missing),
  ).toBeInTheDocument();
  expect(within(dialog).queryByText("db.siard")).not.toBeInTheDocument();
  expect(window.location.search).toBe("");
  for (const request of requests) {
    expect(request.url.href).not.toMatch(/token/i);
    expect(request.body).not.toMatch(/token/i);
  }
});

test.each([
  [404, en.inspect.openFailed],
  [422, en.inspect.cannotOpen],
  [429, en.inspect.tooMany],
  [500, en.inspect.openFailed],
])(
  "a %i answer to opening a listed file shows an error on /open and keeps the entry",
  async (status, text) => {
    stubRoutes({
      ...recentRoutes,
      "POST /api/archive-files": [status, { status }],
    });
    renderAt("/open");

    fireEvent.click(
      await screen.findByRole("button", { name: /^customers\.siard/ }),
    );

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: en.open.title }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await listItems()).toHaveLength(2);
  },
);

test("without recent files the page shows the empty state and Choose file", async () => {
  stubRoutes({ "GET /api/recent-files": [200, []] });
  renderAt("/open");

  expect(await screen.findByText(en.open.empty)).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: en.open.chooseFile }),
  ).toBeEnabled();
});

test("without a session the open page shows the session warning", async () => {
  stubRoutes({ "GET /api/recent-files": [401, { status: 401 }] });
  renderAt("/open");

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
});

test("Remove from list removes the row without a dialog or an open", async () => {
  const requests = stubRemovableList(204);
  renderAt("/open");
  await listItems();

  fireEvent.click(
    screen.getByRole("button", {
      name: en.open.remove.replace("{{name}}", "customers.siard"),
    }),
  );

  await waitFor(() =>
    expect(screen.queryByText("customers.siard")).not.toBeInTheDocument(),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(
    requests
      .filter((request) => request.method !== "GET")
      .map((request) => `${request.method} ${request.url.pathname}`),
  ).toEqual([`DELETE /api/recent-files/${customers.id}`]);
  expect(screen.getByText("orders.siard")).toBeInTheDocument();
});

test.each([
  [500, en.open.removeError],
  [401, en.session.missing],
])(
  "a %i answer to Remove from list shows an error and keeps the row",
  async (status, text) => {
    stubRemovableList(status);
    renderAt("/open");
    await listItems();

    fireEvent.click(
      screen.getByRole("button", {
        name: en.open.remove.replace("{{name}}", "customers.siard"),
      }),
    );

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByText("customers.siard")).toBeInTheDocument();
  },
);

test("Home in the footer returns to the start page without opening anything", async () => {
  const requests = stubRoutes(recentRoutes);
  renderAt("/open");
  await listItems();

  fireEvent.click(screen.getByRole("button", { name: en.open.home }));

  expect(
    await screen.findByRole("region", { name: "SIARD" }),
  ).toBeInTheDocument();
  expect(requests.some((request) => request.method === "POST")).toBe(false);
});

test.each([
  [500, en.open.loadError],
  [401, en.session.missing],
])(
  "Home returns to the start page after a %i answer to the list",
  async (status, text) => {
    const requests = stubRoutes({
      "GET /api/recent-files": [status, { status }],
    });
    renderAt("/open");
    await screen.findByText(text);

    fireEvent.click(screen.getByRole("button", { name: en.open.home }));

    expect(
      await screen.findByRole("region", { name: "SIARD" }),
    ).toBeInTheDocument();
    expect(requests.some((request) => request.method === "POST")).toBe(false);
    expect(window.location.search).toBe("");
    for (const request of requests) {
      expect(request.url.href).not.toMatch(/token/i);
      expect(request.body).not.toMatch(/token/i);
    }
  },
);
