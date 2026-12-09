import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@mui/material/styles";
import { theme } from "../theme";
import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { vi } from "vitest";
import {
  ArchiveBrowser,
  type ArchiveBrowserProps,
} from "../archive/ArchiveBrowser";
import { jsonResponse } from "./index";

const ARCHIVE_ID = "a1";
const BASE = `/api/archives/${ARCHIVE_ID}`;

/** A request's method and JSON body, for handlers that answer writes. */
export interface Sent {
  method: string;
  body: unknown;
}

/**
 * Answers API requests by path; a handler returns [status, body], or undefined for 404. It may return a
 * promise, e.g. to answer later.
 */
export type Handler = (
  path: string,
  query: URLSearchParams,
  sent?: Sent,
) => [number, unknown] | undefined | Promise<[number, unknown] | undefined>;

/** Stubs fetch with the handler and returns the paths and queries of all requests made. */
export function mockApi(handler: Handler) {
  const requests: (URL & { method?: string })[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const url: URL & { method?: string } = new URL(request.url);
      url.method = request.method;
      requests.push(url);
      const text = request.method === "GET" ? "" : await request.text();
      const sent = {
        method: request.method,
        body: text ? JSON.parse(text) : undefined,
      };
      const [status, body] = (await handler(
        url.pathname,
        url.searchParams,
        sent,
      )) ?? [404, undefined];
      return jsonResponse(status, body);
    }),
  );
  return requests;
}

/** How a test mounts the browser: for editing or structure-only. */
export type BrowserOptions = Pick<
  ArchiveBrowserProps,
  "editing" | "saveAs" | "renderActions" | "structureOnly"
>;

/** Renders the browser mounted as an app would, at the given path below the mount point. */
export function renderBrowser(
  below = "",
  onUnauthorized = () => {},
  options: BrowserOptions = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[`/archives/${ARCHIVE_ID}${below}`]}>
          <Routes>
            <Route
              path="archives/:archiveId/*"
              element={
                <ArchiveBrowser
                  archiveId={ARCHIVE_ID}
                  onUnauthorized={onUnauthorized}
                  {...options}
                />
              }
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

/** The view the archive handler serves unless a test passes its own views. */
export const VIEW1 = {
  name: "VIEW1",
  query: "SELECT CINTEGER, CVARCHAR FROM TSIMPLE",
  queryOriginal: null,
  rows: 0,
  columns: [
    {
      position: 1,
      name: "CINTEGER",
      type: "INTEGER",
      cardinality: null,
    },
    {
      position: 2,
      name: "CVARCHAR",
      type: "VARCHAR(256)",
      cardinality: null,
    },
  ],
};

/** The metadata of sample.siard (siard-api test resources), as the archive API returns it. */
export const SAMPLE_METADATA = {
  dbName: "Sample Database",
  description: "SIARD File generated using the SIARD API",
  dataOwner: "Public",
  dataOriginTimespan: "August 2016",
  archiver: "Hartwig Thomas",
  archiverContact: "info@enterag.ch",
  archivalDate: "2018-02-01",
  version: "2.2",
  databaseProduct: "Fictitious SIARD database",
  connection: "jdbc:siard:sample",
  databaseUser: "SampleUser",
  lobFolder: null,
};

const text = (value: string) => ({ type: "text", value, truncated: false });

/**
 * A table: its rows are generated as `r<row>` in every cell. A column is given by its name (then
 * typed `VARCHAR(256)`) or as the table request returns it.
 */
export interface TableFake {
  name: string;
  description?: string | null;
  rows: number;
  columns: (string | { name: string })[];
}

/** A view, type or routine as its own request returns it, without its index. */
type Fake<Children extends string> = { name: string } & {
  [key in Children]: unknown[];
} & Record<string, unknown>;

/** What the archive handler serves; every list is empty by default, except the view VIEW1. */
export interface ArchiveFake {
  /** The only schema's name, in the archive metadata and the schema response. */
  schemaName?: string;
  tables?: TableFake[];
  views?: Fake<"columns">[];
  types?: Fake<"attributes">[];
  routines?: Fake<"parameters">[];
  users?: unknown[];
  roles?: unknown[];
  privileges?: unknown[];
  /** Answers search requests. */
  search?: (query: URLSearchParams) => unknown;
  /** Replaces fields of the archive metadata response, e.g. `formatEditable`. */
  metadata?: Record<string, unknown>;
}

const TABLE_PATH = new RegExp(`^${BASE}/schemas/0/tables/(\\d+)(/rows)?$`);
const DETAIL_PATH = new RegExp(
  `^${BASE}/schemas/0/(views|types|routines)/(\\d+)$`,
);

/** A handler for an archive with one schema, serving the given data. */
export function archiveHandler({
  schemaName = "SampleSchema",
  tables = [],
  views = [VIEW1],
  types = [],
  routines = [],
  users = [],
  roles = [],
  privileges = [],
  search,
  metadata = {},
}: ArchiveFake = {}): Handler {
  const details = { views, types, routines };
  return (path, query) => {
    if (search && path.endsWith("/search")) {
      return [200, search(query)];
    }
    if (path === BASE) {
      return [
        200,
        {
          ...SAMPLE_METADATA,
          userCount: users.length,
          roleCount: roles.length,
          privilegeCount: privileges.length,
          schemas: [{ index: 0, name: schemaName }],
          formatEditable: true,
          fileWritable: true,
          revision: "r1",
          fileName: "sample.siard",
          ...metadata,
        },
      ];
    }
    const lists = { users, roles, privileges };
    for (const kind of ["users", "roles", "privileges"] as const) {
      if (path === `${BASE}/${kind}`) {
        return [200, lists[kind]];
      }
    }
    if (path === `${BASE}/schemas/0`) {
      return [
        200,
        {
          index: 0,
          name: schemaName,
          tables: tables.map((table, index) => ({
            index,
            name: table.name,
            rows: table.rows,
            columnCount: table.columns.length,
          })),
          views: views.map((view, index) => ({
            index,
            name: view.name,
            columnCount: view.columns.length,
            rows: view.rows ?? null,
          })),
          // the list entries carry the overview fields, as the API's TypeRef and RoutineRef do
          types: types.map((type, index) => ({
            index,
            name: type.name,
            category: type.category,
            instantiable: type.instantiable,
            final: type.final,
            base: type.base,
            description: type.description,
            attributeCount: type.attributes.length,
          })),
          routines: routines.map((routine, index) => ({
            index,
            name: routine.name,
            specificName: routine.specificName,
            characteristics: routine.characteristics,
            returnType: routine.returnType,
            parameterCount: routine.parameters.length,
          })),
        },
      ];
    }
    const detail = DETAIL_PATH.exec(path);
    if (detail) {
      const index = Number(detail[2]);
      const item = details[detail[1] as keyof typeof details][index];
      return item ? [200, { ...item, index }] : undefined;
    }
    const match = TABLE_PATH.exec(path);
    const table = match ? tables[Number(match[1])] : undefined;
    if (!match || !table) {
      return undefined;
    }
    if (!match[2]) {
      return [
        200,
        {
          index: Number(match[1]),
          name: table.name,
          description: table.description ?? null,
          rows: table.rows,
          columns: table.columns.map((column, index) =>
            typeof column === "string"
              ? {
                  position: index + 1,
                  name: column,
                  type: "VARCHAR(256)",
                }
              : column,
          ),
        },
      ];
    }
    const offset = Number(query.get("offset"));
    const limit = Number(query.get("limit"));
    const rows = [];
    for (let row = offset; row < Math.min(offset + limit, table.rows); row++) {
      rows.push({ row, cells: table.columns.map(() => text(`r${row}`)) });
    }
    return [200, { total: table.rows, offset, rows }];
  };
}
