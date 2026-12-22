import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import i18n from "../i18n";
import {
  SAMPLE_PRIVILEGES,
  SAMPLE_USERS,
  SFDBOE_PRIVILEGES,
  SFDBOE_ROLES,
  SFDBOE_USERS,
} from "../test/accessLists";
import en from "../i18n/en.json";
import {
  SAMPLE_TABLES,
  SAMPLE_VIEW2 as VIEW2,
  SAMPLE_VIEWS,
  TCOMPLEX,
  TSIMPLE,
} from "../test/tablesAndViews";
import { SAMPLE_ROUTINES, SAMPLE_TYPES } from "../test/typesAndRoutines";
import {
  archiveHandler,
  type Handler,
  mockApi,
  renderBrowser,
  SAMPLE_METADATA,
  VIEW1,
} from "../test/archive";

/**
 * The toggle of a tree node: the node itself when it has no page (e.g. "Tables (2)"), else the
 * button next to its link (e.g. "Show or hide Types (3)").
 */
function queryToggle(label: string) {
  return (
    screen.queryByRole("button", { name: label }) ??
    screen.queryByRole("button", {
      name: i18n.t("archive.structure.toggle", { name: label }),
    })
  );
}

async function findToggle(label: string) {
  return waitFor(() => {
    const toggle = queryToggle(label);
    expect(toggle).not.toBeNull();
    return toggle as HTMLElement;
  });
}

/** Expands a collapsed node of the structure tree, e.g. "Tables (2)" or "Types (3)". */
async function openGroup(label: string) {
  const toggle = await findToggle(label);
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(toggle);
}

/** The overview shows sample.siard's schema name and its empty description. */
function expectSchemaFields() {
  expect(valueOf(document.body, en.archive.schema.field.name)).toBe(
    "SampleSchema",
  );
  expect(valueOf(document.body, en.archive.schema.field.description)).toBe("");
}

/** The text of each data row's first cell. */
function firstCells() {
  return dataRows().map(
    (row) => within(row).getAllByRole("gridcell")[0].textContent,
  );
}

/** The grid's data rows, without its header row. */
function dataRows() {
  return within(screen.getByRole("grid")).getAllByRole("row").slice(1);
}

/** The text of each data row's cells. */
function cellTexts() {
  return dataRows().map((row) =>
    within(row)
      .getAllByRole("gridcell")
      .map((cell) => cell.textContent),
  );
}

/** The links of the content pane, without those of the structure tree. */
function pageLinks() {
  const tree = screen.getByRole("navigation");
  return screen.queryAllByRole("link").filter((link) => !tree.contains(link));
}

/** The handler with the schema request answered by the given status. */
function withoutSchema(base: Handler, status: number): Handler {
  return (path, query) =>
    path === "/api/archives/a1/schemas/0"
      ? [status, { status }]
      : base(path, query);
}

describe("ArchiveBrowser", () => {
  // spec requirement "Shared browse views", scenario "Browse a table"
  it("browses a table", async () => {
    mockApi(archiveHandler({ tables: [TSIMPLE, TCOMPLEX] }));
    renderBrowser();

    await openGroup("Schemas (1)");
    await openGroup("TSIMPLE");
    fireEvent.click(await screen.findByRole("link", { name: "Records (4)" }));

    await screen.findAllByText("r3");
    expect(dataRows()).toHaveLength(4);
    for (const column of TSIMPLE.columns) {
      expect(
        screen.getByRole("columnheader", { name: column.name }),
      ).toBeInTheDocument();
    }
    expect(screen.getByTestId("row-count")).toHaveTextContent("4");
  });

  // spec requirement "Shared browse views", scenario "Paging requests only the needed page"
  it("requests only the needed page", async () => {
    const requests = mockApi(
      archiveHandler({
        tables: [
          { name: "payment", rows: 16049, columns: ["payment_id", "amount"] },
        ],
      }),
    );
    renderBrowser("/schemas/0/tables/0/records");
    await screen.findAllByText("r99");

    fireEvent.click(screen.getByRole("button", { name: /next page/i }));
    await screen.findAllByText("r199");
    fireEvent.click(screen.getByRole("button", { name: /next page/i }));
    await screen.findAllByText("r299");

    const thirdPage = requests.filter(
      (url) =>
        url.pathname.endsWith("/rows") &&
        url.searchParams.get("offset") === "200" &&
        url.searchParams.get("limit") === "100",
    );
    expect(thirdPage).toHaveLength(1);
    expect(dataRows()).toHaveLength(100);
    expect(screen.getAllByText("r200")).not.toHaveLength(0);
    expect(screen.queryAllByText("r199")).toHaveLength(0);
  });

  // spec requirement "Shared browse views", scenario "Search jumps to the match"
  it("search jumps to the match", async () => {
    // the first scan stops at its budget; continued from nextRow, the second one finds row 750
    const searches: URLSearchParams[] = [];
    const requests = mockApi(
      archiveHandler({
        tables: [
          { name: "payment", rows: 16049, columns: ["payment_id", "amount"] },
        ],
        search: (query) => {
          searches.push(query);
          return query.get("afterRow") === "-1"
            ? { found: false, complete: false, nextRow: 500 }
            : { found: true, row: 750, columns: [1], complete: false };
        },
      }),
    );
    renderBrowser("/schemas/0/tables/0/records");
    await screen.findAllByText("r99");

    fireEvent.change(screen.getByLabelText(en.search.table.dialog.search), {
      target: { value: "r750" },
    });
    fireEvent.click(screen.getByRole("button", { name: en.button.next }));

    // rendering the new page's 100 rows can take longer than the default second on a busy machine
    await screen.findAllByText("r750", undefined, { timeout: 3000 });
    await waitFor(() =>
      expect(
        document.querySelector('[role="row"][data-id="750"]'),
      ).toHaveAttribute("aria-selected", "true"),
    );
    // and its matching cell is marked
    const marked = document.querySelectorAll(".search-match");
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveAttribute("data-field", "c1");
    expect(marked[0].closest('[role="row"]')).toHaveAttribute("data-id", "750");
    expect(searches.map((query) => query.get("afterRow"))).toEqual([
      "-1",
      "499",
    ]);
    expect(searches.every((query) => query.get("q") === "r750")).toBe(true);
    const page = requests
      .filter((url) => url.pathname.endsWith("/rows"))
      .at(-1);
    expect(page?.searchParams.get("offset")).toBe("700");
    expect(dataRows()).toHaveLength(100);
  });

  /** The payment table, whose `endpoint` requests answer `status` once `fail.now` is set. */
  function failingRows(status: number, endpoint = "/rows") {
    const fail = { now: false };
    const base = archiveHandler({
      tables: [
        { name: "payment", rows: 16049, columns: ["payment_id", "amount"] },
      ],
    });
    const handler: Handler = (path, query) =>
      fail.now && path.endsWith(endpoint)
        ? [status, { status }]
        : base(path, query);
    return { fail, handler };
  }

  // spec requirement "Shared browse views", scenario "Archive no longer open"
  it("shows that the archive is no longer open", async () => {
    const { fail, handler } = failingRows(404);
    mockApi(handler);
    renderBrowser("/schemas/0/tables/0/records");
    await screen.findAllByText("r99");

    fail.now = true;
    fireEvent.click(screen.getByRole("button", { name: /next page/i }));

    expect(
      await screen.findByText(/not or no longer open/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    expect(screen.queryAllByText(/^r\d+$/)).toHaveLength(0);
  });

  // spec requirement "Shared browse views", scenario "Archive no longer open", for a search request
  it("shows that the archive is no longer open when a search fails", async () => {
    const { fail, handler } = failingRows(404, "/search");
    mockApi(handler);
    renderBrowser("/schemas/0/tables/0/records");
    await screen.findAllByText("r99");

    fail.now = true;
    fireEvent.change(screen.getByLabelText(en.search.table.dialog.search), {
      target: { value: "r750" },
    });
    fireEvent.click(screen.getByRole("button", { name: en.button.next }));

    expect(
      await screen.findByText(/not or no longer open/),
    ).toBeInTheDocument();
    expect(screen.queryAllByText(/^r\d+$/)).toHaveLength(0);
  });

  // spec requirement "Shared browse views", scenario "Session lost"
  it("reports a lost session to the host app", async () => {
    const { fail, handler } = failingRows(401);
    mockApi(handler);
    const onUnauthorized = vi.fn();
    renderBrowser("/schemas/0/tables/0/records", onUnauthorized);
    await screen.findAllByText("r99");

    fail.now = true;
    fireEvent.click(screen.getByRole("button", { name: /next page/i }));

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    expect(screen.queryAllByText(/^r\d+$/)).toHaveLength(0);
  });

  // spec requirement "Shared browse views", scenario "Language"
  it("shows its labels in German", async () => {
    await i18n.changeLanguage("de");
    mockApi(archiveHandler({ tables: [TSIMPLE, TCOMPLEX] }));
    renderBrowser("/schemas/0/tables/0/records");
    await screen.findAllByText("r3");

    expect(
      screen.getByRole("heading", { level: 2, name: "Datensätze TSIMPLE" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Suche")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Weiter" })).toBeInTheDocument();
    expect(
      screen.getByLabelText("Gross-/Kleinschreibung beachten"),
    ).toBeInTheDocument();
    // the grid's own texts follow the language too
    expect(screen.getByText(/1–4 von 4/)).toBeInTheDocument();
    // no raw translation key such as "tableContainer.labelNumberOfRows"
    expect(document.body.textContent).not.toMatch(
      /\b(archive|tableContainer|search|button)\.[A-Za-z.]+/,
    );
  });

  // spec requirement "Shared browse views", scenario "LOB cell offers a download"
  it("offers a download for a LOB cell", async () => {
    const base = archiveHandler({
      tables: [{ name: "TSIMPLE", rows: 1, columns: ["CINTEGER", "CBLOB"] }],
    });
    const handler: Handler = (path, query) =>
      path.endsWith("/rows")
        ? [
            200,
            {
              total: 1,
              offset: 0,
              rows: [
                {
                  row: 0,
                  cells: [
                    { type: "text", value: "1", truncated: false },
                    { type: "lob", length: 2048 },
                  ],
                },
              ],
            },
          ]
        : base(path, query);
    mockApi(handler);
    renderBrowser("/schemas/0/tables/0/records");

    const link = await screen.findByRole("link", {
      name: en.archive.lob.download,
    });
    expect(link).toHaveTextContent("2048 bytes");
    expect(link).toHaveAttribute(
      "href",
      "/api/archives/a1/schemas/0/tables/0/rows/0/columns/1/content",
    );
    expect(link).toHaveAttribute("download");
  });

  // spec requirement "Shared browse views", scenario "View shows its query and columns"
  it("shows a view's query and columns", async () => {
    mockApi(archiveHandler({ tables: [TSIMPLE] }));
    renderBrowser();

    await openGroup("Schemas (1)");
    await openGroup("Views (1)");
    fireEvent.click(await screen.findByRole("link", { name: "VIEW1" }));

    expect(await screen.findByText(VIEW1.query)).toBeInTheDocument();
    const columns = screen.getByRole("grid", {
      name: en.tableContainer.title.columns,
    });
    for (const column of VIEW1.columns) {
      const row = within(columns).getByRole("row", {
        name: new RegExp(column.name),
      });
      expect(row).toHaveTextContent(column.type);
    }
  });

  // spec requirement "Shared browse views", scenario "Switch between tables and views"
  it("switches between tables and views from any page", async () => {
    mockApi(archiveHandler({ tables: [TSIMPLE, TCOMPLEX] }));
    renderBrowser();
    const tree = {
      TSIMPLE: "/archives/a1/schemas/0/tables/0",
      TCOMPLEX: "/archives/a1/schemas/0/tables/1",
      VIEW1: "/archives/a1/schemas/0/views/0",
    };
    await openGroup("Schemas (1)");
    await openGroup("Views (1)");

    for (const name of ["TSIMPLE", "TCOMPLEX", "VIEW1", "TSIMPLE"] as const) {
      fireEvent.click(await screen.findByRole("link", { name }));
      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: new RegExp(name),
        }),
      ).toBeInTheDocument();
      // the tree's links stay the same wherever the browser is
      for (const [link, href] of Object.entries(tree)) {
        expect(screen.getByRole("link", { name: link })).toHaveAttribute(
          "href",
          href,
        );
      }
    }
  });
  // spec requirement "Database metadata view", scenario "Metadata is the start page"
  it("shows the database metadata as start page", async () => {
    mockApi(archiveHandler({ tables: [TSIMPLE, TCOMPLEX] }));
    renderBrowser();

    const entry = await screen.findByRole("link", { name: "Sample Database" });
    expect(screen.getAllByRole("link")[0]).toBe(entry);
    expect(entry).toHaveAttribute("href", "/archives/a1");
    expect(entry).toHaveAttribute("aria-current", "page");
    const metadata = await metadataList();
    for (const [label, value] of [
      [en.archive.metadata.databaseProduct, "Fictitious SIARD database"],
      [en.archive.metadata.connection, "jdbc:siard:sample"],
      [en.archive.metadata.databaseUser, "SampleUser"],
      [en.archive.metadata.dataOwner, "Public"],
      [en.archive.metadata.dataOriginTimespan, "August 2016"],
      [en.archive.metadata.archiver, "Hartwig Thomas"],
      [en.archive.metadata.archiverContact, "info@enterag.ch"],
    ]) {
      expect(valueOf(metadata, label)).toBe(value);
    }
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    // besides the tree's group toggles only the metadata search is a button: there is nothing to save
    expect(
      screen
        .queryAllByRole("button")
        .filter((button) => !button.hasAttribute("aria-expanded"))
        .map((button) => button.textContent),
    ).toEqual([en.archive.metadataSearch.open]);
  });

  // spec requirement "Database metadata view", scenario "Back to the metadata from a table"
  it("goes back to the metadata from a table", async () => {
    mockApi(archiveHandler({ tables: [TSIMPLE, TCOMPLEX] }));
    renderBrowser("/schemas/0/tables/0");
    await screen.findByRole("heading", { level: 2, name: "Table TSIMPLE" });

    fireEvent.click(screen.getByRole("link", { name: "Sample Database" }));

    expect(
      screen.getByRole("link", { name: "Sample Database" }),
    ).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "TSIMPLE" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(await metadataList()).toBeInTheDocument();
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  });

  // spec requirement "Database metadata view", scenario "Missing values"
  it("shows missing metadata values empty", async () => {
    const base = archiveHandler({ tables: [TSIMPLE] });
    mockApi((path, query) =>
      path === "/api/archives/a1"
        ? [
            200,
            {
              ...SAMPLE_METADATA,
              description: null,
              lobFolder: null,
              schemas: [],
            },
          ]
        : base(path, query),
    );
    renderBrowser();

    const metadata = await metadataList();
    expect(valueOf(metadata, en.archive.metadata.description)).toBe("");
    expect(valueOf(metadata, en.archive.metadata.lobFolder)).toBe("");
    expect(document.body.textContent).not.toMatch(/null/);
  });

  // spec requirement "The file name is the structure tree's title", scenario "Title above the tree"
  it("shows the file name as the tree's title", async () => {
    mockApi(archiveHandler());
    renderBrowser();

    const tree = await screen.findByRole("navigation", {
      name: "sample.siard",
    });
    expect(within(tree).getByText("sample.siard")).toBeInTheDocument();
    // the top node stays the database name
    expect(within(tree).getAllByRole("link")[0]).toHaveAccessibleName(
      "Sample Database",
    );
  });

  // spec requirement "Database metadata view", scenario "Archive no longer open"; and "The file name is the
  // structure tree's title", scenario "Archive not open"
  it("shows that the archive is no longer open instead of its metadata", async () => {
    mockApi(() => [404, { status: 404 }]);
    renderBrowser();

    expect(
      await screen.findByText(/not or no longer open/),
    ).toBeInTheDocument();
    expect(screen.queryByText("sample.siard")).not.toBeInTheDocument();
    expect(screen.queryByText("Sample Database")).not.toBeInTheDocument();
    expect(screen.queryByText("Hartwig Thomas")).not.toBeInTheDocument();
  });

  // spec requirement "Database metadata view", scenario "Session lost"; and "The file name is the structure
  // tree's title", scenario "Title without a session"
  it("reports a lost session instead of showing the metadata", async () => {
    mockApi(() => [401, { status: 401 }]);
    const onUnauthorized = vi.fn();
    renderBrowser("", onUnauthorized);

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("sample.siard")).not.toBeInTheDocument();
    expect(screen.queryByText("Sample Database")).not.toBeInTheDocument();
    expect(screen.queryByText("Hartwig Thomas")).not.toBeInTheDocument();
  });

  // spec requirement "Database metadata view", scenario "Language"
  it("shows the metadata labels in German", async () => {
    await i18n.changeLanguage("de");
    mockApi(archiveHandler({ tables: [TSIMPLE] }));
    renderBrowser();

    const metadata = await metadataList();
    expect(valueOf(metadata, "Datenbankprodukt")).toBe(
      "Fictitious SIARD database",
    );
    expect(valueOf(metadata, "Archivierungsdatum")).toBe("01.02.2018");
    expect(document.body.textContent).not.toMatch(
      /\barchive\.metadata\.[A-Za-z]+/,
    );
  });
  describe("schema groups", () => {
    /** sample.siard's schema: two tables, two views, its types and routines. */
    const sampleHandler = () =>
      archiveHandler({
        tables: [TSIMPLE, TCOMPLEX],
        views: [VIEW1, VIEW2],
        types: SAMPLE_TYPES,
        routines: SAMPLE_ROUTINES,
      });
    const GROUPS = ["Types (3)", "Tables (2)", "Routines (2)", "Views (2)"];

    // spec requirement "Schema groups in the structure tree", scenario "Groups of a schema"
    it("groups a schema's entries, collapsed", async () => {
      mockApi(sampleHandler());
      renderBrowser();

      expect(
        await screen.findByRole("link", { name: "Sample Database" }),
      ).toBeInTheDocument();
      await findToggle("Schemas (1)");
      expect(queryToggle("Sample Database")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      expect(screen.getAllByRole("button", { expanded: false })).toEqual([
        queryToggle("Schemas (1)"),
      ]);
      expect(screen.queryByRole("link", { name: "SampleSchema" })).toBeNull();

      await openGroup("Schemas (1)");

      await findToggle("Types (3)");
      expect(queryToggle("SampleSchema")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      expect(queryToggle("Tables (2)")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      for (const name of ["Types (3)", "Routines (2)", "Views (2)"]) {
        expect(queryToggle(name)).toHaveAttribute("aria-expanded", "false");
      }
      expect(
        await screen.findByRole("link", { name: "TSIMPLE" }),
      ).toHaveAttribute("href", "/archives/a1/schemas/0/tables/0");
      expect(await findToggle("TCOMPLEX")).toHaveAttribute(
        "aria-expanded",
        "false",
      );
      // the groups in the desktop's order, and the database with its icon
      const groups = ["Types (3)", "Tables (2)", "Routines (2)", "Views (2)"];
      const toggles = screen
        .getAllByRole("button")
        .filter((button) =>
          groups.some((name) => button === queryToggle(name)),
        );
      expect(toggles).toEqual(groups.map(queryToggle));
      expect(
        within(
          screen.getByRole("link", { name: "Sample Database" }),
        ).getByTestId("StorageIcon"),
      ).toBeInTheDocument();
    });

    // spec requirement "Schema groups in the structure tree", scenario "Group of the shown page
    // starts expanded"
    it("expands the group of the shown page", async () => {
      mockApi(sampleHandler());
      renderBrowser("/schemas/0/tables/0/columns/13");

      expect(
        await screen.findByRole("link", { name: "CINTEGER" }),
      ).toHaveAttribute("aria-current", "page");
      for (const name of [
        "Schemas (1)",
        "SampleSchema",
        "Tables (2)",
        "TSIMPLE",
        "Columns (25)",
      ]) {
        expect(queryToggle(name)).toHaveAttribute("aria-expanded", "true");
      }
      for (const name of [
        "Types (3)",
        "Routines (2)",
        "Views (2)",
        "TCOMPLEX",
      ]) {
        expect(queryToggle(name)).toHaveAttribute("aria-expanded", "false");
      }
    });

    // spec requirement "Schema groups in the structure tree", scenario "Collapse and expand"
    it("collapses and expands a group", async () => {
      mockApi(sampleHandler());
      renderBrowser("/schemas/0/tables/0");
      await screen.findByRole("link", { name: "TCOMPLEX" });
      const tables = queryToggle("Tables (2)") as HTMLElement;

      fireEvent.click(tables);

      await waitFor(() =>
        expect(screen.queryByRole("link", { name: "TSIMPLE" })).toBeNull(),
      );
      expect(screen.queryByRole("link", { name: "TCOMPLEX" })).toBeNull();
      expect(tables).toHaveAttribute("aria-expanded", "false");

      fireEvent.click(tables);

      expect(
        await screen.findByRole("link", { name: "TSIMPLE" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "TCOMPLEX" }),
      ).toBeInTheDocument();
    });

    // spec requirement "Schema groups in the structure tree", scenario "Selecting does not expand"
    it("expands only through the toggle, not by selecting", async () => {
      mockApi(sampleHandler());
      renderBrowser();
      await openGroup("Schemas (1)");

      fireEvent.click(await screen.findByRole("link", { name: "Types (3)" }));

      expect(
        await screen.findByRole("heading", { level: 2, name: "Types" }),
      ).toBeInTheDocument();
      expect(queryToggle("Types (3)")).toHaveAttribute(
        "aria-expanded",
        "false",
      );

      fireEvent.click(await screen.findByRole("link", { name: "TSIMPLE" }));

      expect(
        await screen.findByRole("heading", { level: 2, name: "Table TSIMPLE" }),
      ).toBeInTheDocument();
      expect(queryToggle("TSIMPLE")).toHaveAttribute("aria-expanded", "false");
    });

    // spec requirement "Schema groups in the structure tree", scenario "Empty groups are not shown"
    it("leaves out empty groups", async () => {
      const hrTables = [1, 2, 3, 4, 5, 6].map((n) => ({
        name: `T${n}`,
        rows: 0,
        columns: [],
      }));
      mockApi(
        archiveHandler({ schemaName: "HR", tables: hrTables, views: [] }),
      );
      renderBrowser();
      await openGroup("Schemas (1)");

      await findToggle("Tables (6)");
      expect(screen.getByText("HR")).toBeInTheDocument();
      expect(screen.getAllByRole("button")).toEqual([
        queryToggle("Sample Database"),
        queryToggle("Schemas (1)"),
        queryToggle("HR"),
        queryToggle("Tables (6)"),
        screen.getByRole("button", { name: en.archive.metadataSearch.open }),
      ]);
    });

    // spec requirement "Schema groups in the structure tree", scenario "Schema request fails"
    it("shows that the archive is no longer open when its schema is gone", async () => {
      mockApi(withoutSchema(sampleHandler(), 404));
      renderBrowser("/schemas/0");

      expect(
        await screen.findByText(/not or no longer open/),
      ).toBeInTheDocument();
      for (const name of GROUPS) {
        expect(queryToggle(name)).toBeNull();
      }
    });

    // spec requirement "Schema groups in the structure tree", scenario "Session lost"
    it("reports a lost session instead of the groups", async () => {
      mockApi(withoutSchema(sampleHandler(), 401));
      const onUnauthorized = vi.fn();
      renderBrowser("/schemas/0", onUnauthorized);

      await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
      for (const name of GROUPS) {
        expect(queryToggle(name)).toBeNull();
      }
    });
  });

  describe("schema page and overviews", () => {
    /** sample.siard's schema with its real tables and views. */
    const sample = () =>
      archiveHandler({
        tables: SAMPLE_TABLES,
        views: SAMPLE_VIEWS,
        types: SAMPLE_TYPES,
        routines: SAMPLE_ROUTINES,
      });
    const GROUPS = ["Types (3)", "Tables (2)", "Routines (2)", "Views (2)"];

    // spec requirement "Schema page", scenario "Schema page"
    it("shows the schema with links to its groups", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");

      fireEvent.click(
        await screen.findByRole("link", { name: "SampleSchema" }),
      );

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: "Schema SampleSchema",
        }),
      ).toBeInTheDocument();
      // the name is the heading, not a field as well
      expect(
        screen.queryByText(en.archive.schema.field.name, { selector: "dt" }),
      ).toBeNull();
      expect(valueOf(document.body, en.archive.schema.field.description)).toBe(
        "",
      );
      await waitFor(() => expect(pageLinks()).toHaveLength(4));
      expect(pageLinks().map((link) => link.textContent)).toEqual(GROUPS);
      expect(pageLinks().map((link) => link.getAttribute("href"))).toEqual(
        ["types", "tables", "routines", "views"].map(
          (kind) => `/archives/a1/schemas/0/${kind}`,
        ),
      );
      expect(queryToggle("Tables (2)")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      for (const name of ["Types (3)", "Routines (2)", "Views (2)"]) {
        expect(queryToggle(name)).toHaveAttribute("aria-expanded", "false");
      }

      fireEvent.click(pageLinks()[3]);

      expect(
        await screen.findByRole("heading", { level: 2, name: "Views" }),
      ).toBeInTheDocument();
    });

    // spec requirement "Schema page", scenario "Schema with only tables"
    it("links only the groups the schema has", async () => {
      const hrTables = [1, 2, 3, 4, 5, 6].map((n) => ({
        name: `T${n}`,
        rows: 0,
        columns: [],
      }));
      mockApi(
        archiveHandler({ schemaName: "HR", tables: hrTables, views: [] }),
      );
      renderBrowser();
      await openGroup("Schemas (1)");

      fireEvent.click(await screen.findByRole("link", { name: "HR" }));

      await screen.findByRole("heading", { level: 2, name: "Schema HR" });
      await waitFor(() => expect(pageLinks()).toHaveLength(1));
      expect(pageLinks()[0]).toHaveTextContent("Tables (6)");
    });

    // spec requirement "Schema page", scenario "Schema request fails"
    it("shows that the archive is no longer open instead of the schema", async () => {
      mockApi(withoutSchema(sample(), 404));
      renderBrowser("/schemas/0");

      expect(
        await screen.findByText(/not or no longer open/),
      ).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Tables (2)" })).toBeNull();
    });

    // spec requirement "Schema page", scenario "Session lost"
    it("reports a lost session instead of the schema", async () => {
      mockApi(withoutSchema(sample(), 401));
      const onUnauthorized = vi.fn();
      renderBrowser("/schemas/0", onUnauthorized);

      await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
      expect(screen.queryByText("SampleSchema")).toBeNull();
      expect(screen.queryByRole("link", { name: "Tables (2)" })).toBeNull();
    });

    // spec requirement "Tables and views overviews", scenario "Tables overview", and spec
    // requirement "Kind of a detail page", scenario "Overview without a kind"
    it("lists the tables and filters them", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");

      fireEvent.click(await screen.findByRole("link", { name: "Tables (2)" }));

      expect(
        await screen.findByRole("heading", { level: 2, name: "Tables" }),
      ).toBeInTheDocument();
      await waitFor(() => expect(dataRows()).toHaveLength(2));
      expectSchemaFields();
      expect(
        screen.getAllByRole("columnheader").map((header) => header.textContent),
      ).toEqual(["Row", "Table name", "Columns", "Records"]);
      expect(cellTexts()).toEqual([
        ["1", "TSIMPLE", "25", "4"],
        ["2", "TCOMPLEX", "5", "2"],
      ]);
      expect(queryToggle("Tables (2)")).toHaveAttribute(
        "aria-expanded",
        "true",
      );

      fireEvent.change(await screen.findByRole("searchbox"), {
        target: { value: "complex" },
      });

      await waitFor(() => expect(dataRows()).toHaveLength(1));
      expect(cellTexts()[0][1]).toBe("TCOMPLEX");
    });

    // spec requirement "Tables and views overviews", scenario "Views overview"
    it("lists the views", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");

      fireEvent.click(await screen.findByRole("link", { name: "Views (2)" }));

      await waitFor(() => expect(dataRows()).toHaveLength(2));
      expect(
        screen.getAllByRole("columnheader").map((header) => header.textContent),
      ).toEqual(["Row", "View name", "Columns", "Records"]);
      expect(cellTexts()).toEqual([
        ["1", "VIEW1", "3", "0"],
        ["2", "VIEW2", "2", "0"],
      ]);
    });

    // spec requirement "Tables and views overviews", scenario "View without a row count"
    it("shows a missing row count empty", async () => {
      mockApi(
        archiveHandler({
          views: [SAMPLE_VIEWS[0], { ...SAMPLE_VIEWS[1], rows: null }],
        }),
      );
      renderBrowser("/schemas/0/views");

      await waitFor(() => expect(dataRows()).toHaveLength(2));
      expect(cellTexts()[1]).toEqual(["2", "VIEW2", "2", ""]);
      const grid = screen.getByRole("grid");
      expect(grid.textContent).not.toMatch(/null|-1/);
    });

    // spec requirement "Tables and views overviews", scenario "Schema request fails"
    it("shows that the archive is no longer open instead of the tables", async () => {
      mockApi(withoutSchema(sample(), 404));
      renderBrowser("/schemas/0/tables");

      expect(
        await screen.findByText(/not or no longer open/),
      ).toBeInTheDocument();
      expect(screen.queryByText("TSIMPLE")).toBeNull();
    });

    // spec requirement "Tables and views overviews", scenario "Session lost"
    it("reports a lost session instead of the views", async () => {
      mockApi(withoutSchema(sample(), 401));
      const onUnauthorized = vi.fn();
      renderBrowser("/schemas/0/views", onUnauthorized);

      await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
      expect(screen.queryByText("VIEW2")).toBeNull();
    });
  });

  describe("schemas overview", () => {
    const sample = () =>
      archiveHandler({
        tables: SAMPLE_TABLES,
        views: SAMPLE_VIEWS,
        types: SAMPLE_TYPES,
        routines: SAMPLE_ROUTINES,
      });

    // spec requirement "Schemas overview", scenario "Schemas overview"
    it("lists the schemas with their counts", async () => {
      mockApi(sample());
      renderBrowser();

      fireEvent.click(await screen.findByRole("link", { name: "Schemas (1)" }));

      expect(
        await screen.findByRole("heading", { level: 2, name: "Schemas" }),
      ).toBeInTheDocument();
      await waitFor(() => expect(cellTexts()[0]?.[3]).toBe("3"));
      expect(
        screen.getAllByRole("columnheader").map((header) => header.textContent),
      ).toEqual([
        "Row",
        "Schema name",
        "Description",
        "Types",
        "Tables",
        "Routines",
        "Views",
      ]);
      expect(cellTexts()).toEqual([
        ["1", "SampleSchema", "", "3", "2", "2", "2"],
      ]);
      expect(queryToggle("Schemas (1)")).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    });

    // spec requirement "Schemas overview", scenario "Filter"
    it("filters the schemas", async () => {
      const names = ["HR", "OE", "MDSYS"];
      mockApi((path) => {
        if (path === "/api/archives/a1") {
          return [
            200,
            {
              ...SAMPLE_METADATA,
              schemas: names.map((name, index) => ({ index, name })),
            },
          ];
        }
        const schema = /^\/api\/archives\/a1\/schemas\/(\d+)$/.exec(path);
        return schema
          ? [
              200,
              {
                index: Number(schema[1]),
                name: names[Number(schema[1])],
                description: null,
                tables: [],
                views: [],
                types: [],
                routines: [],
              },
            ]
          : undefined;
      });
      renderBrowser("/schemas");

      await waitFor(() => expect(dataRows()).toHaveLength(3));
      fireEvent.change(await screen.findByRole("searchbox"), {
        target: { value: "oe" },
      });

      await waitFor(() => expect(dataRows()).toHaveLength(1));
      expect(cellTexts()[0][1]).toBe("OE");
    });

    // spec requirement "Schemas overview", scenario "Schema request fails"
    it("shows that the archive is no longer open instead of the schemas", async () => {
      mockApi(withoutSchema(sample(), 404));
      renderBrowser("/schemas");

      expect(
        await screen.findByText(/not or no longer open/),
      ).toBeInTheDocument();
      expect(screen.queryByRole("grid")).toBeNull();
    });

    // spec requirement "Schemas overview", scenario "Session lost"
    it("reports a lost session instead of the schemas", async () => {
      mockApi(withoutSchema(sample(), 401));
      const onUnauthorized = vi.fn();
      renderBrowser("/schemas", onUnauthorized);

      await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
      expect(screen.queryByText("SampleSchema")).toBeNull();
    });
  });

  describe("view and table pages", () => {
    /** sample.siard's schema with its real tables, views, types and routines. */
    const sample = () =>
      archiveHandler({
        tables: SAMPLE_TABLES,
        views: SAMPLE_VIEWS,
        types: SAMPLE_TYPES,
        routines: SAMPLE_ROUTINES,
      });
    /** The handler with one request answered by the given status. */
    const failing = (path: string, status: number): Handler => {
      const base = sample();
      return (requested, query) =>
        requested === `/api/archives/a1${path}`
          ? [status, { status }]
          : base(requested, query);
    };

    // spec requirement "View page", scenario "View page"
    it("shows a view's fields and columns", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");

      await openGroup("Views (2)");
      fireEvent.click(await screen.findByRole("link", { name: "VIEW2" }));

      expect(
        await screen.findByRole("heading", { level: 2, name: "View VIEW2" }),
      ).toBeInTheDocument();
      const field = en.archive.view.field;
      expect(valueOf(document.body, field.queryOriginal)).toBe(
        "SELECT COL1, COL2 FROM SOMETABLE",
      );
      expect(valueOf(document.body, field.query)).toBe("");
      expect(valueOf(document.body, field.rows)).toBe("0");
      expect(valueOf(document.body, field.description)).toBe(
        "Projection of SOMETABLE",
      );
      await waitFor(() => expect(dataRows()).toHaveLength(2));
      expect(cellTexts()).toEqual([
        ["1", "ID", "INTEGER", ""],
        ["2", "NAME", "VARCHAR(256)", ""],
      ]);

      fireEvent.change(await screen.findByRole("searchbox"), {
        target: { value: "name" },
      });

      await waitFor(() => expect(dataRows()).toHaveLength(1));
      expect(cellTexts()[0][1]).toBe("NAME");
    });

    // spec requirement "View page", scenario "Column without an SQL type"
    it("shows a column without an SQL type empty", async () => {
      mockApi(sample());
      renderBrowser("/schemas/0/views/0");

      await waitFor(() => expect(dataRows()).toHaveLength(3));
      expect(cellTexts()[2]).toEqual(["3", "CONTENT", "", ""]);
      expect(document.body.textContent).not.toMatch(/null/);
    });

    // spec requirement "View page", scenario "View request fails"
    it("shows that the archive is no longer open instead of the view", async () => {
      mockApi(failing("/schemas/0/views/1", 404));
      renderBrowser("/schemas/0/views/1");

      expect(
        await screen.findByText(/not or no longer open/),
      ).toBeInTheDocument();
      expect(screen.queryByRole("grid")).toBeNull();
    });

    // spec requirement "View page", scenario "Session lost"
    it("reports a lost session instead of the view", async () => {
      mockApi(failing("/schemas/0/views/1", 401));
      const onUnauthorized = vi.fn();
      renderBrowser("/schemas/0/views/1", onUnauthorized);

      await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
      expect(screen.queryByText(/SOMETABLE/)).toBeNull();
      expect(screen.queryByRole("grid")).toBeNull();
    });

    // spec requirement "Table page", scenario "Table page"
    it("shows a table's fields and columns", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");

      fireEvent.click(await screen.findByRole("link", { name: "TSIMPLE" }));

      expect(
        await screen.findByRole("heading", { level: 2, name: "Table TSIMPLE" }),
      ).toBeInTheDocument();
      // the name is the heading, not a field as well
      expect(
        screen.queryByText(en.archive.table.field.name, { selector: "dt" }),
      ).toBeNull();
      expect(valueOf(document.body, en.tableContainer.labelNumberOfRows)).toBe(
        "4",
      );
      expect(valueOf(document.body, en.archive.table.field.description)).toBe(
        "Sample table with all predefined SQL data types",
      );
      await waitFor(() => expect(dataRows()).toHaveLength(25));
      expect(
        screen.getAllByRole("columnheader").map((header) => header.textContent),
      ).toEqual(["Position", "Column name", "Column type"]);
      expect(cellTexts()[0].slice(0, 2)).toEqual(["1", "CCHAR"]);
      // the columns, not the records
      expect(screen.queryByText("r0")).toBeNull();
      expect(screen.queryByTestId("row-count")).toBeNull();

      fireEvent.change(await screen.findByRole("searchbox"), {
        target: { value: "cint" },
      });

      await waitFor(() => expect(dataRows()).toHaveLength(4));
      expect(cellTexts().map((cells) => cells[1])).toEqual([
        "CINTEGER",
        "CINTERVALYEAR",
        "CINTERVALDAY",
        "CINTERVALSECOND",
      ]);
    });

    // spec requirement "Table page", scenario "Columns node"
    it("opens the table page from its columns node", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");
      await openGroup("TSIMPLE");

      const columns = await screen.findByRole("link", { name: "Columns (25)" });
      expect(columns).toHaveAttribute(
        "href",
        "/archives/a1/schemas/0/tables/0/columns",
      );
      fireEvent.click(columns);

      expect(
        await screen.findByRole("heading", { level: 2, name: "Table TSIMPLE" }),
      ).toBeInTheDocument();
      await waitFor(() => expect(dataRows()).toHaveLength(25));
    });

    // spec requirement "Records page", scenario "Records page", and spec requirement "Kind of a
    // detail page": "Records" above the table's name, which no field repeats
    it("shows a table's records on their own page", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");
      await openGroup("TSIMPLE");

      const records = await screen.findByRole("link", { name: "Records (4)" });
      expect(records).toHaveAttribute(
        "href",
        "/archives/a1/schemas/0/tables/0/records",
      );
      fireEvent.click(records);

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: "Records TSIMPLE",
        }),
      ).toBeInTheDocument();
      await screen.findAllByText("r3");
      expect(dataRows()).toHaveLength(4);
      expect(
        screen.queryByText(en.archive.table.field.name, { selector: "dt" }),
      ).toBeNull();
      expect(screen.getByTestId("row-count")).toHaveTextContent("4");
    });

    // spec requirement "Records page", scenario "Records request fails"
    it("shows that the archive is no longer open instead of the records", async () => {
      mockApi(failing("/schemas/0/tables/0/rows", 404));
      renderBrowser("/schemas/0/tables/0/records");

      expect(
        await screen.findByText(/not or no longer open/),
      ).toBeInTheDocument();
      expect(screen.queryAllByText(/^r\d+$/)).toHaveLength(0);
    });

    // spec requirement "Records page", scenario "Session lost"
    it("reports a lost session instead of the records", async () => {
      mockApi(failing("/schemas/0/tables/0/rows", 401));
      const onUnauthorized = vi.fn();
      renderBrowser("/schemas/0/tables/0/records", onUnauthorized);

      await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
      expect(screen.queryAllByText(/^r\d+$/)).toHaveLength(0);
    });

    it("shows a missing table description empty", async () => {
      mockApi(archiveHandler({ tables: [{ ...TSIMPLE, description: null }] }));
      renderBrowser("/schemas/0/tables/0");

      await screen.findByRole("heading", { level: 2, name: "Table TSIMPLE" });
      expect(valueOf(document.body, en.archive.table.field.description)).toBe(
        "",
      );
      expect(document.body.textContent).not.toMatch(/null/);
    });

    // spec requirement "Table page", scenario "Table request fails", and spec requirement "Kind of
    // a detail page", scenario "Page request fails"
    it("shows that the archive is no longer open instead of the table", async () => {
      mockApi(failing("/schemas/0/tables/0", 404));
      renderBrowser("/schemas/0/tables/0");

      expect(
        await screen.findByText(/not or no longer open/),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Sample table with/)).toBeNull();
      expect(screen.queryByRole("grid")).toBeNull();
      expect(screen.queryByText("Table")).toBeNull();
    });

    // spec requirement "Table page", scenario "Session lost", and spec requirement "Kind of a
    // detail page", scenario "Session lost"
    it("reports a lost session instead of the table", async () => {
      mockApi(failing("/schemas/0/tables/0", 401));
      const onUnauthorized = vi.fn();
      renderBrowser("/schemas/0/tables/0", onUnauthorized);

      await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
      expect(screen.queryByText(/Sample table with/)).toBeNull();
      expect(screen.queryByRole("grid")).toBeNull();
      expect(screen.queryByText("Table")).toBeNull();
    });

    // spec requirement "Kind of a detail page", scenario "Kind in the heading"
    // and scenario "Name only in the heading"
    it("names the kind of each detail page in its heading", async () => {
      const { archive } = en;
      const pages = [
        ["/schemas/0", "Schema SampleSchema", archive.schema],
        ["/schemas/0/tables/0", "Table TSIMPLE", archive.table],
        ["/schemas/0/tables/0/columns/13", "Column CINTEGER", archive.column],
        ["/schemas/0/views/1", "View VIEW2", archive.view],
        ["/schemas/0/types/1", "Type TUDTS", archive.type],
        [
          "/schemas/0/types/1/attributes/2",
          "Attribute SOUND",
          archive.attribute,
        ],
        ["/schemas/0/routines/1", "Routine compare", archive.routine],
        [
          "/schemas/0/routines/1/parameters/0",
          "Parameter s1",
          archive.parameter,
        ],
      ] as const;
      for (const [path, heading, texts] of pages) {
        mockApi(sample());
        const { unmount } = renderBrowser(path);

        expect(
          await screen.findByRole("heading", { level: 2, name: heading }),
        ).toBeInTheDocument();
        // the fields have loaded, and none repeats the name of the heading
        await waitFor(() =>
          expect(document.querySelectorAll("dt").length).toBeGreaterThan(0),
        );
        expect(
          screen.queryByText(texts.field.name, { selector: "dt" }),
        ).toBeNull();
        unmount();
      }
    });

    // spec requirement "Kind of a detail page", scenario "Language"
    it("names the kind in German", async () => {
      await i18n.changeLanguage("de");
      mockApi(sample());
      renderBrowser("/schemas/0/tables/0");

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: "Tabelle TSIMPLE",
        }),
      ).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/\barchive\./);
    });
  });

  describe("column pages", () => {
    const sample = () =>
      archiveHandler({
        tables: SAMPLE_TABLES,
        views: SAMPLE_VIEWS,
        types: SAMPLE_TYPES,
        routines: SAMPLE_ROUTINES,
      });
    const field = en.archive.column.field;

    // spec requirement "Column page", scenario "Column of a table"
    it("shows a column of a table", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");
      await openGroup("TSIMPLE");
      await openGroup("Columns (25)");

      // spec requirement "Table page", scenario "Columns node": the node lists the 25 columns
      const cinteger = await screen.findByRole("link", { name: "CINTEGER" });
      expect(
        screen
          .getAllByRole("link")
          .filter((link) =>
            /\/tables\/0\/columns\/\d+$/.test(link.getAttribute("href") ?? ""),
          ),
      ).toHaveLength(25);
      expect(cinteger).toHaveAttribute(
        "href",
        "/archives/a1/schemas/0/tables/0/columns/13",
      );
      fireEvent.click(cinteger);

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: "Column CINTEGER",
        }),
      ).toBeInTheDocument();
      expect(valueOf(document.body, field.position)).toBe("14");
      expect(valueOf(document.body, field.type)).toBe("INTEGER");
      expect(valueOf(document.body, field.nullable)).toBe("false");
      for (const empty of [
        field.typeSchema,
        field.typeName,
        field.lobFolder,
        field.mimeType,
        field.cardinality,
      ]) {
        expect(valueOf(document.body, empty)).toBe("");
      }
      expect(document.body.textContent).not.toMatch(/null/);
    });

    // spec requirement "Column page", scenario "Column with a LOB folder"
    it("shows a column's LOB folder as text only", async () => {
      const cclob = { ...TSIMPLE.columns[2], lobFolder: "../lobs/" };
      const requests = mockApi(
        archiveHandler({ tables: [{ ...TSIMPLE, columns: [cclob] }] }),
      );
      renderBrowser("/schemas/0/tables/0/columns/0");

      await screen.findByRole("heading", { level: 2, name: "Column CCLOB" });
      expect(valueOf(document.body, field.lobFolder)).toBe("../lobs/");
      expect(screen.queryByRole("link", { name: "../lobs/" })).toBeNull();
      expect(requests.some((url) => url.href.includes("lobs"))).toBe(false);
    });

    // spec requirement "Column page", scenario "Column of a view"
    it("shows a column of a view", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");
      await openGroup("Views (2)");
      await openGroup("VIEW1");

      fireEvent.click(await screen.findByRole("link", { name: "Columns (3)" }));

      expect(
        await screen.findByRole("heading", { level: 2, name: "View VIEW1" }),
      ).toBeInTheDocument();

      await openGroup("Columns (3)");
      fireEvent.click(await screen.findByRole("link", { name: "CONTENT" }));

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: "Column CONTENT",
        }),
      ).toBeInTheDocument();
      expect(valueOf(document.body, field.typeSchema)).toBe("SampleSchema");
      expect(valueOf(document.body, field.typeName)).toBe("TUDTS");
      expect(valueOf(document.body, field.type)).toBe("");
    });

    /** The handler with one request answered by the given status. */
    const failing = (path: string, status: number): Handler => {
      const base = sample();
      return (requested, query) =>
        requested === `/api/archives/a1${path}`
          ? [status, { status }]
          : base(requested, query);
    };

    // spec requirement "Column page", scenario "Column request fails"
    it("shows that the archive is no longer open instead of the column", async () => {
      mockApi(failing("/schemas/0/tables/0", 404));
      renderBrowser("/schemas/0/tables/0/columns/13");

      expect(
        await screen.findByText(/not or no longer open/),
      ).toBeInTheDocument();
      expect(screen.queryByText(field.position)).toBeNull();
    });

    // spec requirement "Column page", scenario "Session lost"
    it("reports a lost session instead of the column", async () => {
      mockApi(failing("/schemas/0/views/0", 401));
      const onUnauthorized = vi.fn();
      renderBrowser("/schemas/0/views/0/columns/2", onUnauthorized);

      await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
      expect(screen.queryByText(field.position)).toBeNull();
    });
  });

  describe("types and attributes", () => {
    const sample = () =>
      archiveHandler({ tables: [TSIMPLE], types: SAMPLE_TYPES });

    // spec requirement "Types, attributes and their pages", scenario "Types overview"
    it("lists the types and filters them", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");

      fireEvent.click(await screen.findByRole("link", { name: "Types (3)" }));

      await waitFor(() => expect(dataRows()).toHaveLength(3));
      expectSchemaFields();
      expect(
        screen.getAllByRole("columnheader").map((header) => header.textContent),
      ).toEqual([
        "Name",
        "Category",
        "Instantiable",
        "Final",
        "Base type",
        "Description",
        "Attributes",
      ]);
      expect(firstCells()[0]).toBe("TDISTINCT");
      expect(cellTexts().map((cells) => cells[6])).toEqual(["0", "3", "2"]);
      fireEvent.change(await screen.findByRole("searchbox"), {
        target: { value: "tudt" },
      });
      await waitFor(() => expect(firstCells()).toEqual(["TUDTS", "TUDTC"]));
    });

    // spec requirement "Types, attributes and their pages", scenario "Type page and its attributes"
    it("shows a type with its attributes", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");
      await openGroup("Types (3)");

      fireEvent.click(await screen.findByRole("link", { name: "TUDTS" }));

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: "Type TUDTS",
        }),
      ).toBeInTheDocument();
      expect(valueOf(document.body, en.archive.type.field.category)).toBe(
        "udt",
      );
      await waitFor(() => expect(dataRows()).toHaveLength(3));
      const sound = dataRows()[2];
      expect(within(sound).getByText("SOUND")).toBeInTheDocument();
      expect(within(sound).getByText("BLOB")).toBeInTheDocument();
      await openGroup("TUDTS");
      await openGroup("Attributes (3)");
      expect(
        await screen.findByRole("link", { name: "Attributes (3)" }),
      ).toHaveAttribute("href", "/archives/a1/schemas/0/types/1/attributes");
      const attributes = await screen.findByRole("list", {
        name: "TUDTS: Attributes",
      });
      await waitFor(() =>
        expect(
          within(attributes)
            .getAllByRole("link")
            .map((link) => link.textContent),
        ).toEqual(["TABLEID", "TRANSCRIPTION", "SOUND"]),
      );
      fireEvent.change(await screen.findByRole("searchbox"), {
        target: { value: "sound" },
      });
      await waitFor(() => expect(firstCells()).toEqual(["SOUND"]));
    });

    // spec requirement "Types, attributes and their pages", scenario "Type without attributes"
    it("shows a type without attributes", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");
      await openGroup("Types (3)");

      fireEvent.click(await screen.findByRole("link", { name: "TDISTINCT" }));

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: "Type TDISTINCT",
        }),
      ).toBeInTheDocument();
      expect(valueOf(document.body, en.archive.type.field.base)).toBe(
        "INTEGER",
      );
      expect(dataRows()).toHaveLength(0);
      expect(queryToggle("TDISTINCT")).toBeNull();
      expect(screen.queryByRole("link", { name: /^Attributes/ })).toBeNull();
    });

    // spec requirement "Types, attributes and their pages", scenario "Attribute page"
    it("shows an attribute", async () => {
      mockApi(sample());
      renderBrowser("/schemas/0/types/2");
      await openGroup("TUDTC");
      await openGroup("Attributes (2)");

      fireEvent.click(await screen.findByRole("link", { name: "NESTEDROW" }));

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: "Attribute NESTEDROW",
        }),
      ).toBeInTheDocument();
      const field = en.archive.attribute.field;
      for (const [label, value] of [
        [field.position, "2"],
        [field.typeSchema, "SampleSchema"],
        [field.typeName, "TUDTS"],
        [field.type, ""],
        [field.defaultValue, ""],
        [field.cardinality, ""],
      ]) {
        expect(valueOf(document.body, label)).toBe(value);
      }
      expect(document.body.textContent).not.toMatch(/\bnull\b/);
    });

    /** The handler with the type request answered by the given status. */
    function failingType(status: number): Handler {
      const base = sample();
      return (path, query) =>
        path.endsWith("/types/1") ? [status, { status }] : base(path, query);
    }

    // spec requirement "Types, attributes and their pages", scenario "Type request fails"
    it("shows that the archive is no longer open instead of the type", async () => {
      mockApi(failingType(404));
      renderBrowser("/schemas/0/types/1");

      expect(
        await screen.findByText(/not or no longer open/),
      ).toBeInTheDocument();
      expect(screen.queryByText("TRANSCRIPTION")).toBeNull();
    });

    // spec requirement "Types, attributes and their pages", scenario "Session lost"
    it("reports a lost session instead of the type", async () => {
      mockApi(failingType(401));
      const onUnauthorized = vi.fn();
      renderBrowser("/schemas/0/types/1", onUnauthorized);

      await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
      expect(screen.queryByText("TRANSCRIPTION")).toBeNull();
    });

    // spec requirement "Types, attributes and their pages", scenario "Language"
    it("shows the types in German", async () => {
      await i18n.changeLanguage("de");
      mockApi(sample());
      renderBrowser("/schemas/0/types");

      await waitFor(() => expect(dataRows()).toHaveLength(3));
      expect(
        screen.getByRole("columnheader", { name: "Basistyp" }),
      ).toBeInTheDocument();
      expect(within(dataRows()[0]).getAllByText("true")).toHaveLength(2);
      expect(
        screen.getByRole("link", { name: "Typen (3)" }),
      ).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/\barchive\./);
    });
  });

  describe("routines and parameters", () => {
    const sample = () =>
      archiveHandler({ tables: [TSIMPLE], routines: SAMPLE_ROUTINES });

    // spec requirement "Routines, parameters and their pages", scenario "Routines overview"
    it("lists the routines", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");

      fireEvent.click(
        await screen.findByRole("link", { name: "Routines (2)" }),
      );

      await waitFor(() => expect(dataRows()).toHaveLength(2));
      expectSchemaFields();
      expect(
        screen.getAllByRole("columnheader").map((header) => header.textContent),
      ).toEqual([
        "Row",
        "Routine name",
        "Specific name",
        "Characteristics",
        "Return type",
        "Parameters",
      ]);
      expect(
        within(dataRows()[1])
          .getAllByRole("gridcell")
          .map((cell) => cell.textContent),
      ).toEqual(["2", "compare", "compare", "", "INTEGER", "2"]);
    });

    // spec requirement "Routines, parameters and their pages", scenario "Routine page with source"
    it("shows a routine with its source and parameters", async () => {
      mockApi(sample());
      renderBrowser();
      await openGroup("Schemas (1)");
      await openGroup("Routines (2)");

      fireEvent.click(await screen.findByRole("link", { name: "compare" }));

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: "Routine compare",
        }),
      ).toBeInTheDocument();
      expect(valueOf(document.body, en.archive.routine.field.returnType)).toBe(
        "INTEGER",
      );
      const source = valueOf(document.body, en.archive.routine.field.source);
      expect(source?.split(/\r?\n/)).toHaveLength(6);
      expect(source).toMatch(/^int iCompare = 0;/);
      await waitFor(() => expect(dataRows()).toHaveLength(2));
      expect(
        dataRows().map(
          (row) => within(row).getAllByRole("gridcell")[1].textContent,
        ),
      ).toEqual(["s1", "s2"]);
      await openGroup("compare");
      await openGroup("Parameters (2)");
      expect(
        await screen.findByRole("link", { name: "Parameters (2)" }),
      ).toHaveAttribute("href", "/archives/a1/schemas/0/routines/1/parameters");
      const parameters = await screen.findByRole("list", {
        name: "compare: Parameters",
      });
      await waitFor(() =>
        expect(
          within(parameters)
            .getAllByRole("link")
            .map((link) => link.textContent),
        ).toEqual(["s1", "s2"]),
      );
      fireEvent.change(await screen.findByRole("searchbox"), {
        target: { value: "s2" },
      });
      await waitFor(() => expect(dataRows()).toHaveLength(1));
      expect(within(dataRows()[0]).getByText("s2")).toBeInTheDocument();
    });

    // spec requirement "Routines, parameters and their pages", scenario "Parameter page"
    it("shows a parameter", async () => {
      mockApi(sample());
      renderBrowser("/schemas/0/routines/1");
      await openGroup("compare");
      await openGroup("Parameters (2)");

      fireEvent.click(await screen.findByRole("link", { name: "s2" }));

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: "Parameter s2",
        }),
      ).toBeInTheDocument();
      const field = en.archive.parameter.field;
      for (const [label, value] of [
        [field.position, "2"],
        [field.mode, "IN"],
        [field.type, "VARCHAR(256)"],
        [field.typeSchema, ""],
        [field.typeName, ""],
        [field.typeOriginal, ""],
        [field.cardinality, ""],
        [field.description, ""],
      ]) {
        expect(valueOf(document.body, label)).toBe(value);
      }
      expect(document.body.textContent).not.toMatch(/\bnull\b/);
    });

    // spec requirement "Routines, parameters and their pages", scenario "Routine without parameters"
    it("shows a routine without parameters", async () => {
      // INSERT_ORD_LINE of sfdboe.siard, schema OE: sample.siard has no routine without parameters
      const withoutParameters = {
        name: "INSERT_ORD_LINE",
        specificName: "INSERT_ORD_LINE",
        characteristics: null,
        returnType: null,
        source: null,
        body: null,
        description: null,
        parameters: [],
      };
      mockApi(
        archiveHandler({ schemaName: "OE", routines: [withoutParameters] }),
      );
      renderBrowser();
      await openGroup("Schemas (1)");
      await openGroup("Routines (1)");

      fireEvent.click(
        await screen.findByRole("link", { name: "INSERT_ORD_LINE" }),
      );

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: "Routine INSERT_ORD_LINE",
        }),
      ).toBeInTheDocument();
      expect(dataRows()).toHaveLength(0);
      expect(queryToggle("INSERT_ORD_LINE")).toBeNull();
      expect(screen.queryByRole("link", { name: /^Parameters/ })).toBeNull();
    });

    /** The handler with the routine request answered by the given status. */
    function failingRoutine(status: number): Handler {
      const base = sample();
      return (path, query) =>
        path.endsWith("/routines/1") ? [status, { status }] : base(path, query);
    }

    // spec requirement "Routines, parameters and their pages", scenario "Routine request fails"
    it("shows that the archive is no longer open instead of the routine", async () => {
      mockApi(failingRoutine(404));
      renderBrowser("/schemas/0/routines/1");

      expect(
        await screen.findByText(/not or no longer open/),
      ).toBeInTheDocument();
      expect(screen.queryByText(/iCompare/)).toBeNull();
      expect(screen.queryByText("s1")).toBeNull();
    });

    // spec requirement "Routines, parameters and their pages", scenario "Session lost"
    it("reports a lost session instead of the routine", async () => {
      mockApi(failingRoutine(401));
      const onUnauthorized = vi.fn();
      renderBrowser("/schemas/0/routines/1", onUnauthorized);

      await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
      expect(screen.queryByText(/iCompare/)).toBeNull();
      expect(screen.queryByText("s1")).toBeNull();
    });

    // spec requirement "Routines, parameters and their pages", scenario "Language"
    it("shows a routine in German", async () => {
      await i18n.changeLanguage("de");
      mockApi(sample());
      renderBrowser("/schemas/0/routines/1");
      await openGroup("compare");

      expect(
        await screen.findByRole("link", { name: "Parameter (2)" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Routinen (2)" }),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Quellcode der Routine", { selector: "dt" }),
      ).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/\barchive\./);
    });
  });

  describe("users, roles and privileges", () => {
    const SFDBOE = {
      users: SFDBOE_USERS,
      roles: SFDBOE_ROLES,
      privileges: SFDBOE_PRIVILEGES,
    };

    /** The quick filter's text field, expanded from its toolbar button if needed. */
    async function filterField() {
      const field = await screen.findByRole("searchbox");
      return field;
    }

    async function showPrivileges() {
      const requests = mockApi(
        archiveHandler({ tables: [TSIMPLE], ...SFDBOE }),
      );
      renderBrowser("/privileges");
      await waitFor(() => expect(dataRows()).toHaveLength(25));
      return requests;
    }

    // spec requirement "Users, roles and privileges views", scenario "Tree entries"
    it("lists users, roles and privileges after the schemas", async () => {
      mockApi(archiveHandler({ tables: [TSIMPLE], ...SFDBOE }));
      renderBrowser();
      await openGroup("Schemas (1)");

      await screen.findByRole("link", { name: "Privileges (25)" });
      // the schema's tables and views come with a request of their own
      await openGroup("Views (1)");
      await screen.findByRole("link", { name: "VIEW1" });
      const names = screen.getAllByRole("link").map((link) => link.textContent);
      expect(names.slice(-4)).toEqual([
        "VIEW1",
        "Users (2)",
        "Roles (2)",
        "Privileges (25)",
      ]);
      for (const [name, href] of [
        ["Users (2)", "/archives/a1/users"],
        ["Roles (2)", "/archives/a1/roles"],
        ["Privileges (25)", "/archives/a1/privileges"],
      ]) {
        expect(screen.getByRole("link", { name })).toHaveAttribute(
          "href",
          href,
        );
      }
    });

    // spec requirement "Users, roles and privileges views", scenario "Empty lists have no entry"
    it("leaves out an empty list", async () => {
      mockApi(
        archiveHandler({
          tables: [TSIMPLE],
          users: SAMPLE_USERS,
          privileges: SAMPLE_PRIVILEGES,
        }),
      );
      renderBrowser();

      expect(
        await screen.findByRole("link", { name: "Privileges (1)" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Users (2)" }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /^Roles/ })).toBeNull();
    });

    // spec requirement "Users, roles and privileges views", scenario "Privileges table"
    it("shows the privileges and the roles", async () => {
      mockApi(archiveHandler({ tables: [TSIMPLE], ...SFDBOE }));
      renderBrowser();

      fireEvent.click(
        await screen.findByRole("link", { name: "Privileges (25)" }),
      );

      await waitFor(() => expect(dataRows()).toHaveLength(25));
      for (const column of Object.values(en.archive.access.column).filter(
        (label) => !["User name", "Name", "Administrator"].includes(label),
      )) {
        expect(
          screen.getByRole("columnheader", { name: column }),
        ).toBeInTheDocument();
      }
      fireEvent.click(screen.getByRole("link", { name: "Roles (2)" }));
      await waitFor(() => expect(dataRows()).toHaveLength(2));
      expect(dataRows().map((row) => row.textContent)).toEqual([
        "PMOE",
        "BIOE",
      ]);
    });

    // spec requirement "Users, roles and privileges views", scenario "Filter"
    it("filters the privileges in the browser", async () => {
      const requests = await showPrivileges();
      const before = requests.length;

      fireEvent.change(await filterField(), { target: { value: "pm" } });

      await waitFor(() => expect(dataRows()).toHaveLength(8));
      for (const row of dataRows()) {
        expect(within(row).getByText("PM")).toBeInTheDocument();
      }
      expect(requests).toHaveLength(before);
      fireEvent.change(await filterField(), { target: { value: "" } });
      await waitFor(() => expect(dataRows()).toHaveLength(25));
    });

    // spec requirement "Users, roles and privileges views", scenario "Filter with several words"
    it("filters by every word", async () => {
      await showPrivileges();

      fireEvent.change(await filterField(), {
        target: { value: "pm references" },
      });

      await waitFor(() => expect(dataRows()).toHaveLength(1));
      const row = dataRows()[0];
      expect(within(row).getByText("REFERENCES")).toBeInTheDocument();
      expect(
        within(row).getByText("OE.PRODUCT_INFORMATION"),
      ).toBeInTheDocument();
      expect(within(row).getByText("PM")).toBeInTheDocument();
    });

    // spec requirement "Users, roles and privileges views", scenario "Filter without match"
    it("says when the filter matches nothing", async () => {
      await showPrivileges();

      fireEvent.change(await filterField(), { target: { value: "xyz" } });

      expect(await screen.findByText("No results found.")).toBeInTheDocument();
      expect(dataRows()).toHaveLength(0);
    });

    function failingPrivileges(status: number) {
      const base = archiveHandler({ tables: [TSIMPLE], ...SFDBOE });
      const handler: Handler = (path, query) =>
        path.endsWith("/privileges") ? [status, { status }] : base(path, query);
      return handler;
    }

    // spec requirement "Users, roles and privileges views", scenario "Archive no longer open"
    it("shows that the archive is no longer open instead of the privileges", async () => {
      mockApi(failingPrivileges(404));
      renderBrowser("/privileges");

      expect(
        await screen.findByText(/not or no longer open/),
      ).toBeInTheDocument();
      expect(screen.queryByText("HR.COUNTRIES")).toBeNull();
    });

    // spec requirement "Users, roles and privileges views", scenario "Session lost"
    it("reports a lost session instead of showing the privileges", async () => {
      mockApi(failingPrivileges(401));
      const onUnauthorized = vi.fn();
      renderBrowser("/privileges", onUnauthorized);

      await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
      expect(screen.queryByText("HR.COUNTRIES")).toBeNull();
    });

    // spec requirement "Users, roles and privileges views", scenario "Language"
    it("shows the access list labels in German", async () => {
      await i18n.changeLanguage("de");
      await showPrivileges();

      expect(
        screen.getByRole("link", { name: "Rollen (2)" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("columnheader", { name: "Empfänger" }),
      ).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/\barchive\.access\./);
    });
  });

  // spec requirement "Structure-only mode without records"
  describe("structure-only mode", () => {
    const sample = () =>
      archiveHandler({ tables: [TSIMPLE, TCOMPLEX], views: SAMPLE_VIEWS });

    it("table page lists columns and the number of records", async () => {
      const requests = mockApi(sample());
      renderBrowser("", () => {}, { structureOnly: true });
      await openGroup("Schemas (1)");
      await openGroup("TSIMPLE");

      // the preview counts the rows but holds none: no "Records (n)" node
      expect(
        await screen.findByRole("link", { name: "Columns (25)" }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /^Records/ })).toBeNull();
      fireEvent.click(screen.getByRole("link", { name: "TSIMPLE" }));

      expect(
        await screen.findByRole("heading", { level: 2, name: "Table TSIMPLE" }),
      ).toBeInTheDocument();
      await waitFor(() => expect(dataRows()).toHaveLength(25));
      // the preview counts each table's records while loading, as the desktop's preview shows them
      expect(valueOf(document.body, en.tableContainer.labelNumberOfRows)).toBe(
        "4",
      );
      expect(valueOf(document.body, en.archive.table.field.description)).toBe(
        "Sample table with all predefined SQL data types",
      );
      expect(
        requests.filter((url) => url.pathname.endsWith("/rows")),
      ).toHaveLength(0);
    });

    it("no records page", async () => {
      const requests = mockApi(sample());
      renderBrowser("/schemas/0/tables/0/records", () => {}, {
        structureOnly: true,
      });

      await screen.findByRole("navigation");
      expect(screen.queryByText("r0")).toBeNull();
      expect(
        requests.filter((url) => url.pathname.endsWith("/rows")),
      ).toHaveLength(0);
    });

    it("tables overview with the number of records", async () => {
      mockApi(sample());
      renderBrowser("/schemas/0/tables", () => {}, { structureOnly: true });

      await waitFor(() => expect(dataRows()).toHaveLength(2));
      expect(
        screen.getAllByRole("columnheader").map((header) => header.textContent),
      ).toEqual(["Row", "Table name", "Columns", "Records"]);
    });

    it("normal mode unchanged", async () => {
      mockApi(sample());
      renderBrowser("/schemas/0/tables/0");

      await screen.findByRole("heading", { level: 2, name: "Table TSIMPLE" });
      expect(valueOf(document.body, en.tableContainer.labelNumberOfRows)).toBe(
        "4",
      );
    });

    it("session lost in structure-only mode", async () => {
      const onUnauthorized = vi.fn();
      mockApi((path, query) =>
        path === "/api/archives/a1/schemas/0/tables/0"
          ? [401, { status: 401 }]
          : sample()(path, query),
      );
      renderBrowser("/schemas/0/tables/0", onUnauthorized, {
        structureOnly: true,
      });

      await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
      expect(screen.queryByRole("navigation")).toBeNull();
      expect(screen.queryByText("TSIMPLE")).toBeNull();
    });
  });
});

/** The metadata view's field area (one description list per group), once shown. */
function metadataList() {
  return screen.findByRole("region", {
    name: i18n.t("archive.metadata.title"),
  });
}

/** The text of the value next to a label in the description list. */
function valueOf(list: HTMLElement, label: string) {
  const term = within(list).getByText(label, { selector: "dt" });
  return term.nextElementSibling?.textContent;
}
