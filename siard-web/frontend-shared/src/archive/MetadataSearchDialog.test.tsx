import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import i18n from "../i18n";
import en from "../i18n/en.json";
import type { components } from "../api/core-schema";
import { archiveHandler, mockApi, renderBrowser } from "../test/archive";
import { SAMPLE_TABLES, SAMPLE_VIEWS } from "../test/tablesAndViews";
import { GROUPS } from "./ArchiveMetadataView";
import { COLUMN_FIELDS } from "./ColumnViews";
import { fieldLabel } from "./MetadataSearchDialog";
import { PARAMETER_FIELDS, ROUTINE_FIELDS } from "./RoutineViews";
import { TABLE_FIELDS } from "./TableViews";
import { ATTRIBUTE_FIELDS, TYPE_FIELDS } from "./TypeViews";
import { VIEW_FIELDS } from "./ViewViews";

type Hit = components["schemas"]["MetadataHitDto"];
type Answer = [number, unknown];

const SEARCH = "/api/archives/a1/metadata/search";
const S = en.archive.metadataSearch;

const TSIMPLE_HIT: Hit = {
  path: "/schemas/0/tables/0",
  kind: "table",
  name: "TSIMPLE",
  parents: ["SampleSchema"],
  fields: ["name"],
};
const DATABASE_HIT: Hit = {
  path: "",
  kind: "database",
  name: "Sample Database",
  parents: [],
  fields: ["dbName"],
};

function columnHit(i: number): Hit {
  return {
    path: `/schemas/0/tables/0/columns/${i}`,
    kind: "column",
    name: `C${i}`,
    parents: ["SampleSchema", "TSIMPLE"],
    fields: ["description"],
  };
}

interface SearchBody {
  q: string;
  offset: number;
  changes: { path: string; field: string; value: string }[];
}

/** sample.siard's browse API, with `search` answering the metadata search; returns the requests and search bodies. */
function mockSearch(
  search: (body: SearchBody) => Answer,
  metadata: Record<string, unknown> = {},
) {
  const bodies: SearchBody[] = [];
  const requests = mockApi((path, query, sent) => {
    if (path === SEARCH && sent?.method === "POST") {
      const body = sent.body as SearchBody;
      bodies.push(body);
      return search(body);
    }
    return archiveHandler({
      tables: SAMPLE_TABLES,
      views: SAMPLE_VIEWS,
      metadata,
    })(path, query);
  });
  return { requests, bodies };
}

const found = (hits: Hit[], total = hits.length): Answer => [
  200,
  { total, offset: 0, hits },
];

async function openDialog() {
  fireEvent.click(await screen.findByRole("button", { name: S.open }));
  return screen.findByRole("dialog", { name: S.title });
}

function searchFor(dialog: HTMLElement, term: string) {
  const field = within(dialog).getByRole("textbox", { name: S.term });
  fireEvent.change(field, { target: { value: term } });
  fireEvent.submit(field.closest("form") as HTMLFormElement);
}

describe("metadata search button", () => {
  it.each([
    ["database page", ""],
    ["table page", "/schemas/0/tables/0"],
    ["column page", "/schemas/0/tables/0/columns/0"],
  ])("is on the %s and opens the dialog", async (_page, below) => {
    mockSearch(() => found([]));
    renderBrowser(below);

    const dialog = await openDialog();

    expect(within(dialog).getByText(S.text)).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: en.button.close }),
    ).toBeInTheDocument();
  });
});

describe("metadata search dialog", () => {
  it("searches on Enter with the draft and shows the total and the hits", async () => {
    const { bodies } = mockSearch(() => found([DATABASE_HIT, TSIMPLE_HIT]));
    renderBrowser();
    const dialog = await openDialog();
    expect(
      within(dialog).getByRole("button", { name: S.search }),
    ).toBeDisabled();

    searchFor(dialog, "tsimple");

    expect(
      await within(dialog).findByText("Found on 2 pages"),
    ).toBeInTheDocument();
    expect(bodies).toEqual([{ q: "tsimple", offset: 0, changes: [] }]);
    const items = within(dialog).getAllByRole("button", {
      name: /SIARD file|Table TSIMPLE/,
    });
    // title and count, then each matched field's label as its own tag
    expect(items[0]).toHaveTextContent(`${en.archive.metadata.title} (1)`);
    expect(
      within(items[0]).getByText(en.archive.metadata.dbName),
    ).toBeInTheDocument();
    expect(items[0]).not.toHaveTextContent("SampleSchema");
    expect(items[1]).toHaveTextContent("Table TSIMPLE (1)");
    expect(within(items[1]).getByText(S.name)).toBeInTheDocument();
    expect(within(items[1]).getByText("SampleSchema")).toBeInTheDocument();
  });

  it("names one page in the singular", async () => {
    mockSearch(() => found([TSIMPLE_HIT]));
    renderBrowser();
    const dialog = await openDialog();

    searchFor(dialog, "tsimple");

    expect(await within(dialog).findByText(S.foundOne)).toBeInTheDocument();
  });

  it("says when nothing was found", async () => {
    mockSearch(() => found([]));
    renderBrowser();
    const dialog = await openDialog();

    searchFor(dialog, "zz-no-such-value-zz");

    expect(await within(dialog).findByText(S.nodata)).toBeInTheDocument();
    expect(within(dialog).queryByText(/Found on/)).toBeNull();
    expect(
      within(dialog).queryByRole("button", { name: S.showMore }),
    ).toBeNull();
  });

  it("loads the next batch with Show more until all hits are shown", async () => {
    const all = Array.from({ length: 150 }, (_, i) => columnHit(i));
    const { bodies } = mockSearch((body) => [
      200,
      {
        total: 150,
        offset: body.offset,
        hits: all.slice(body.offset, body.offset + 100),
      },
    ]);
    renderBrowser();
    const dialog = await openDialog();
    searchFor(dialog, "c");
    fireEvent.click(await within(dialog).findByText(S.showMore));

    // the hits' titles by text: a role query computes 150 accessible names on every retry, too slow for jsdom
    const titles = () => within(dialog).queryAllByText(/^Column C\d+ \(\d+\)$/);
    await waitFor(() => expect(titles()).toHaveLength(150));
    expect(bodies.map((body) => body.offset)).toEqual([0, 100]);
    expect(titles()[99]).toHaveTextContent("Column C99");
    expect(within(dialog).getByText("Found on 150 pages")).toBeInTheDocument();
    expect(within(dialog).queryByText(S.showMore)).toBeNull();
  });

  it("opens a hit's page and closes", async () => {
    mockSearch(() => found([TSIMPLE_HIT]));
    renderBrowser();
    const dialog = await openDialog();
    searchFor(dialog, "tsimple");

    fireEvent.click(
      await within(dialog).findByRole("button", { name: /Table TSIMPLE/ }),
    );

    expect(
      await screen.findByRole("heading", { name: "Table TSIMPLE" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes with the × and with Escape", async () => {
    mockSearch(() => found([]));
    renderBrowser();

    fireEvent.click(
      within(await openDialog()).getByRole("button", { name: en.button.close }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.keyDown(await openDialog(), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("shows the error message on a failed search and keeps the term", async () => {
    mockSearch(() => [500, { title: "boom" }]);
    renderBrowser();
    const dialog = await openDialog();

    searchFor(dialog, "tsimple");

    expect(
      await within(dialog).findByText(en.archive.contentLoadError),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("textbox", { name: S.term })).toHaveValue(
      "tsimple",
    );
  });

  it("keeps the shown hits when Show more fails", async () => {
    mockSearch((body) =>
      body.offset === 0 ? found([TSIMPLE_HIT], 2) : [500, { title: "boom" }],
    );
    renderBrowser();
    const dialog = await openDialog();
    searchFor(dialog, "tsimple");

    fireEvent.click(await within(dialog).findByText(S.showMore));

    expect(
      await within(dialog).findByText(en.archive.contentLoadError),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Table TSIMPLE (1)")).toBeInTheDocument();
  });

  it("hands a lost session to the host and shows no hit", async () => {
    mockSearch(() => [401, { title: "Unauthorized" }]);
    const onUnauthorized = vi.fn();
    renderBrowser("", onUnauthorized);
    const dialog = await openDialog();

    searchFor(dialog, "tsimple");

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: /Table TSIMPLE/ })).toBeNull();
  });

  it("hands a lost session on Show more to the host and keeps no hit", async () => {
    const all = Array.from({ length: 150 }, (_, i) => columnHit(i));
    mockSearch((body) =>
      body.offset === 0
        ? [200, { total: 150, offset: 0, hits: all.slice(0, 100) }]
        : [401, { title: "Unauthorized" }],
    );
    const onUnauthorized = vi.fn();
    renderBrowser("", onUnauthorized);
    const dialog = await openDialog();
    searchFor(dialog, "c");

    fireEvent.click(await within(dialog).findByText(S.showMore));

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalled());
    expect(screen.queryByText(/^Column C\d+ \(\d+\)$/)).toBeNull();
  });

  it("hands a lost session to the host when searching again after the focus came back", async () => {
    let sessionLost = false;
    mockSearch(() =>
      sessionLost ? [401, { title: "Unauthorized" }] : found([TSIMPLE_HIT]),
    );
    const onUnauthorized = vi.fn();
    renderBrowser("", onUnauthorized);
    const dialog = await openDialog();
    searchFor(dialog, "tsimple");
    await within(dialog).findByText("Found on 1 page");
    sessionLost = true;
    fireEvent.focus(window);

    searchFor(dialog, "tsimple");

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalled());
    expect(screen.queryByText(/^Found on /)).toBeNull();
    expect(screen.queryByRole("button", { name: /Table TSIMPLE/ })).toBeNull();
  });

  it("hands a lost session to the host when an opened hit's page is refused", async () => {
    const TABLE = "/api/archives/a1/schemas/0/tables/0";
    mockApi((path, query, sent) => {
      if (path === SEARCH && sent?.method === "POST") {
        return found([TSIMPLE_HIT]);
      }
      if (path === TABLE) {
        return [401, { title: "Unauthorized" }];
      }
      return archiveHandler({ tables: SAMPLE_TABLES, views: SAMPLE_VIEWS })(
        path,
        query,
      );
    });
    const onUnauthorized = vi.fn();
    renderBrowser("", onUnauthorized);
    const dialog = await openDialog();
    searchFor(dialog, "tsimple");

    fireEvent.click(
      await within(dialog).findByRole("button", { name: /Table TSIMPLE/ }),
    );

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalled());
    expect(
      screen.queryByText("Sample table with all predefined SQL data types"),
    ).toBeNull();
  });

  it("lists the unsaved changes when Show more finds the archive closed", async () => {
    const all = Array.from({ length: 150 }, (_, i) => columnHit(i));
    mockSearch((body) =>
      body.offset === 0
        ? [200, { total: 150, offset: 0, hits: all.slice(0, 100) }]
        : [404, { title: "Not Found" }],
    );
    renderBrowser("/schemas/0/tables/0", () => {}, { editing: true });
    fireEvent.change(
      await screen.findByRole("textbox", {
        name: en.archive.table.field.description,
      }),
      { target: { value: "a draftonly text" } },
    );
    const dialog = await openDialog();
    searchFor(dialog, "c");

    fireEvent.click(await within(dialog).findByText(S.showMore));

    expect(
      await screen.findByText(en.archive.edit.lost.notOpen),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.archive.edit.lost.changes),
    ).toHaveTextContent("a draftonly text");
    expect(screen.queryByText(/^Column C\d+ \(\d+\)$/)).toBeNull();
  });

  it("shows the closed-archive message when the archive is gone", async () => {
    mockSearch(() => [404, { title: "Not Found" }]);
    renderBrowser();
    const dialog = await openDialog();

    searchFor(dialog, "tsimple");

    expect(await screen.findByText(en.archive.notOpen)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Table TSIMPLE/ })).toBeNull();
  });

  it("keeps the shown hits when the window gets the focus again", async () => {
    const { bodies } = mockSearch(() => found([TSIMPLE_HIT]));
    renderBrowser();
    const dialog = await openDialog();
    searchFor(dialog, "tsimple");
    await within(dialog).findByRole("button", { name: /Table TSIMPLE/ });

    fireEvent.focus(window);
    window.dispatchEvent(new Event("visibilitychange"));

    expect(
      within(dialog).getByRole("button", { name: /Table TSIMPLE/ }),
    ).toBeInTheDocument();
    expect(bodies).toHaveLength(1);
  });

  it("sends the own draft after another tab saved (design D9)", async () => {
    const metadata: Record<string, unknown> = { revision: "r1" };
    const { bodies } = mockSearch(() => found([DATABASE_HIT]), metadata);
    renderBrowser("/schemas/0/tables/0", () => {}, { editing: true });
    fireEvent.change(
      await screen.findByRole("textbox", {
        name: en.archive.table.field.description,
      }),
      { target: { value: "a draftonly text" } },
    );
    // another tab saves a new database description; this window reloads the archive when it gets the focus
    metadata.description = "bsaved text";
    metadata.revision = "r2";
    fireEvent.focus(window);

    const dialog = await openDialog();
    searchFor(dialog, "text");
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].changes).toEqual([
      {
        path: "/schemas/0/tables/0",
        field: "description",
        value: "a draftonly text",
      },
    ]);
    fireEvent.click(
      await within(dialog).findByRole("button", { name: /SIARD file/ }),
    );

    expect(await screen.findByText("bsaved text")).toBeInTheDocument();
  });
});

/**
 * Fails `tsc` (npm run typecheck) when the response of a page has a field the page does not list: the search matches
 * every response field but the ones below (MetadataSearchFieldsTest), so each must be shown on its page (design D2).
 */
type Schemas = components["schemas"];
/** The same exceptions as MetadataSearchFieldsTest: indexes, counts, lists and app state. */
type NotSearched =
  | "index"
  | "columns"
  | "attributes"
  | "parameters"
  | "tables"
  | "views"
  | "types"
  | "routines"
  | "userCount"
  | "roleCount"
  | "privilegeCount"
  | "schemas"
  | "formatEditable"
  | "fileWritable"
  | "revision"
  | "fileName"
  | "lob";
/** The searched fields of a response that its page does not show; the name is shown in the heading. */
type NotShown<Response, Shown extends string> = Exclude<
  keyof Response,
  Shown | "name" | NotSearched
>;
/** Compiles only when `Fields` is empty; otherwise the error names the fields. */
function noneUnshown<Fields extends never>(): Fields[] {
  return [];
}

describe("pages", () => {
  it("show every field the search can match", () => {
    const unshown = [
      ...noneUnshown<
        NotShown<Schemas["ArchiveDto"], (typeof GROUPS)[number][number]>
      >(),
      // the schema page shows its description (SchemaFields)
      ...noneUnshown<NotShown<Schemas["SchemaDto"], "description">>(),
      ...noneUnshown<
        NotShown<Schemas["TableDto"], (typeof TABLE_FIELDS)[number]>
      >(),
      ...noneUnshown<
        NotShown<Schemas["ViewDto"], (typeof VIEW_FIELDS)[number]>
      >(),
      ...noneUnshown<
        NotShown<Schemas["ColumnDto"], (typeof COLUMN_FIELDS)[number]>
      >(),
      ...noneUnshown<
        NotShown<Schemas["TypeDto"], (typeof TYPE_FIELDS)[number]>
      >(),
      ...noneUnshown<
        NotShown<Schemas["AttributeDto"], (typeof ATTRIBUTE_FIELDS)[number]>
      >(),
      ...noneUnshown<
        NotShown<Schemas["RoutineDto"], (typeof ROUTINE_FIELDS)[number]>
      >(),
      ...noneUnshown<
        NotShown<Schemas["ParameterDto"], (typeof PARAMETER_FIELDS)[number]>
      >(),
    ];
    expect(unshown).toEqual([]);
  });
});

describe("field labels", () => {
  // the pages' own field lists, and the name their heading shows
  const FIELDS: Record<Hit["kind"], readonly string[]> = {
    database: GROUPS.flat(),
    schema: ["name", "description"],
    table: ["name", ...TABLE_FIELDS],
    view: ["name", ...VIEW_FIELDS],
    column: ["name", ...COLUMN_FIELDS],
    type: ["name", ...TYPE_FIELDS],
    attribute: ["name", ...ATTRIBUTE_FIELDS],
    routine: ["name", ...ROUTINE_FIELDS],
    parameter: ["name", ...PARAMETER_FIELDS],
  };

  it.each(Object.entries(FIELDS))(
    "has a label for every field of a %s page",
    (kind, fields) => {
      for (const field of fields) {
        const label = fieldLabel(
          kind as Hit["kind"],
          field as Hit["fields"][number],
          i18n.t,
        );
        expect(label, field).not.toBe(field);
        expect(label, field).not.toMatch(/^archive\./);
      }
    },
  );

  it("labels a name shown only in the page heading as Name", () => {
    expect(fieldLabel("schema", "name", i18n.t)).toBe(S.name);
    expect(fieldLabel("column", "name", i18n.t)).toBe(S.name);
  });
});
