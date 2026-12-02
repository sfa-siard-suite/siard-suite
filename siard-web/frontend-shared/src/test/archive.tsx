import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@mui/material/styles";
import { theme } from "../theme";
import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { vi } from "vitest";
import { ArchiveBrowser } from "../archive/ArchiveBrowser";
import { jsonResponse } from "./index";

const ARCHIVE_ID = "a1";
const BASE = `/api/archives/${ARCHIVE_ID}`;

/** Answers API requests by path; a handler returns [status, body], or undefined for 404. */
export type Handler = (
  path: string,
  query: URLSearchParams,
) => [number, unknown] | undefined;

/** Stubs fetch with the handler and returns the paths and queries of all requests made. */
export function mockApi(handler: Handler) {
  const requests: URL[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      requests.push(url);
      const [status, body] = handler(url.pathname, url.searchParams) ?? [
        404,
        undefined,
      ];
      return jsonResponse(status, body);
    }),
  );
  return requests;
}

/** Renders the browser mounted as an app would, at the given path below the mount point. */
export function renderBrowser(below = "", onUnauthorized = () => {}) {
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
                />
              }
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

/** The detail of the schema's only view. */
export const VIEW1 = {
  index: 0,
  name: "VIEW1",
  query: "SELECT CINTEGER, CVARCHAR FROM TSIMPLE",
  columns: [
    { index: 0, name: "CINTEGER", type: "INTEGER" },
    { index: 1, name: "CVARCHAR", type: "VARCHAR(256)" },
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
 * A handler for one schema with the given tables; rows are generated as `r<row>` per cell, and
 * search requests are answered by the optional `search` handler.
 */
/** The users, roles and privileges an archive handler serves; none by default. */
export interface AccessLists {
  users: unknown[];
  roles: unknown[];
  privileges: unknown[];
}

const NO_ACCESS: AccessLists = { users: [], roles: [], privileges: [] };

export function archiveHandler(
  tables: { name: string; rows: number; columns: string[] }[],
  search?: (query: URLSearchParams) => unknown,
  access: AccessLists = NO_ACCESS,
): Handler {
  return (path, query) => {
    if (search && path.endsWith("/search")) {
      return [200, search(query)];
    }
    if (path === BASE) {
      return [
        200,
        {
          ...SAMPLE_METADATA,
          userCount: access.users.length,
          roleCount: access.roles.length,
          privilegeCount: access.privileges.length,
          schemas: [{ index: 0, name: "SampleSchema" }],
        },
      ];
    }
    for (const kind of ["users", "roles", "privileges"] as const) {
      if (path === `${BASE}/${kind}`) {
        return [200, access[kind]];
      }
    }
    if (path === `${BASE}/schemas/0`) {
      return [
        200,
        {
          index: 0,
          name: "SampleSchema",
          tables: tables.map((table, index) => ({
            index,
            name: table.name,
            rows: table.rows,
          })),
          views: [{ index: 0, name: "VIEW1" }],
        },
      ];
    }
    if (path === `${BASE}/schemas/0/views/0`) {
      return [200, VIEW1];
    }
    const match =
      /^\/api\/archives\/a1\/schemas\/0\/tables\/(\d+)(\/rows)?$/.exec(path);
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
          rows: table.rows,
          columns: table.columns.map((name, index) => ({
            index,
            name,
            type: "VARCHAR(256)",
          })),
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
