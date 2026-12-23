import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import {
  DataGrid,
  type GridColDef,
  gridClasses,
  gridRowsMetaSelector,
  useGridApiRef,
} from "@mui/x-data-grid";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import type { components } from "../api/core-schema";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { gridLocaleText } from "./gridLocale";
import { PaneTitle, SectionTitle } from "./PaneTitle";
import { MetadataGrid } from "./MetadataGrid";
import { MetadataField, MetadataFieldGroup } from "./MetadataField";
import { displayed, displayValue } from "./metadataValue";
import { GroupOverview, useSchema } from "./SchemaView";
import { type Match, TableSearch } from "./TableSearch";

type CellDto = components["schemas"]["CellDto"];

/** One page size (archive design D12): the Community grid's maximum. */
const PAGE_SIZE = 100;

type GridRow = { id: number } & Record<string, CellDto | number>;

/** The class of the search's matching cell (improve-table-search D7). */
const MATCH_CLASS = "search-match";

/** The class of the search match's row, highlighted instead of selected, so that Ctrl+C copies the focused cell (D7, D13). */
const MATCH_ROW_CLASS = "search-match-row";

/** How many animation frames the scroll to a match waits at most for the grid to measure and render its rows. */
const MAX_SCROLL_FRAMES = 30;

const OVERVIEW_COLUMNS = ["row", "name", "columnCount", "rows"] as const;

/** The schema's tables, as the desktop's schema overview with its row number. */
export function TablesView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  return (
    <GroupOverview
      archiveId={archiveId}
      kind="tables"
      title={t("tableContainer.title.tables")}
      columns={OVERVIEW_COLUMNS.map((field) => ({
        field,
        headerName: t(`archive.tables.column.${field}`),
      }))}
    />
  );
}

/** The table's fields in the desktop table form's order, without its name: the heading shows it. */
export const TABLE_FIELDS = ["rows", "description"] as const;

/** The label keys of the table's fields, shared with the metadata search's hits. */
export const TABLE_LABELS = {
  rows: "tableContainer.labelNumberOfRows",
  description: "archive.table.field.description",
} as const satisfies Record<(typeof TABLE_FIELDS)[number], string>;

const COLUMN_FIELDS = ["position", "name", "type"] as const;

/**
 * A table, as the desktop's table form: its name as the heading, its number of records and
 * description and a grid of its columns. Also the page of its "Columns (n)" node; its records have their own page.
 */
export function TableView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const { s, t: tableIndex } = useParams();
  const table = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}/tables/{t}",
    { params: { path: { archiveId, s: Number(s), t: Number(tableIndex) } } },
  );
  useReportError(table.error);
  const schemaName = useSchema(archiveId).data?.name ?? "";
  const data = table.data;
  if (!data) {
    return null;
  }
  const columnsTitle = t("tableContainer.title.columns");
  return (
    <>
      <PaneTitle kind={t("archive.kind.table")}>{data.name}</PaneTitle>
      <MetadataFieldGroup>
        {TABLE_FIELDS.map((field) => (
          <MetadataField
            key={field}
            label={t(TABLE_LABELS[field])}
            value={displayValue(data[field])}
            edit={
              field === "description"
                ? {
                    path: `/schemas/${s}/tables/${tableIndex}`,
                    field,
                    location: [schemaName, data.name ?? ""],
                  }
                : undefined
            }
          />
        ))}
      </MetadataFieldGroup>
      <SectionTitle>{columnsTitle}</SectionTitle>
      <MetadataGrid
        columns={COLUMN_FIELDS.map((field) => ({
          field,
          headerName: t(`archive.column.header.${field}`),
        }))}
        entries={displayed(data.columns)}
        loading={false}
        label={columnsTitle}
      />
    </>
  );
}

/**
 * A table's records, as the desktop's records form: the heading "Records" above the table's name,
 * its number of records, the search and the records paged on the server; the 1-based page lives in
 * `?page=`.
 */
export function RecordsView({ archiveId }: { archiveId: string }) {
  const { s: schemaIndex, t: tableIndex } = useParams();
  // a new table starts without a search match
  return (
    <RecordsContent
      key={`${schemaIndex}/${tableIndex}`}
      archiveId={archiveId}
      schemaIndex={Number(schemaIndex)}
      tableIndex={Number(tableIndex)}
    />
  );
}

function RecordsContent({
  archiveId,
  schemaIndex,
  tableIndex,
}: {
  archiveId: string;
  schemaIndex: number;
  tableIndex: number;
}) {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const path = { archiveId, s: schemaIndex, t: tableIndex };
  const [match, setMatch] = useState<Match | null>(null);
  const apiRef = useGridApiRef();

  const table = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}/tables/{t}",
    {
      params: { path },
    },
  );
  const rows = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}/tables/{t}/rows",
    {
      params: {
        path,
        query: {
          offset: (page - 1) * PAGE_SIZE,
          limit: PAGE_SIZE,
        },
      },
    },
  );
  useReportError(table.error);
  useReportError(rows.error);

  const columnNames = useMemo(
    () => (table.data?.columns ?? []).map((column) => column.name ?? ""),
    [table.data],
  );

  // stable grid inputs: the grid reprocesses all columns or rows when it gets new arrays
  const columns = useMemo<GridColDef<GridRow>[]>(
    () =>
      // the cells of a row are in the columns' order, so a column's list index is its cell index
      (table.data?.columns ?? []).map((column, c) => ({
        field: `c${c}`,
        headerName: column.name,
        description: column.type,
        minWidth: 120,
        flex: 1,
        sortable: false,
        filterable: false,
        // what Ctrl+C copies from the focused cell (D13)
        valueFormatter: (value: CellDto | undefined) => shownText(value, t),
        // shows the text Ctrl+C copies; a large object's as its download link
        renderCell: ({ value, formattedValue, row }) =>
          (value as CellDto | undefined)?.type === "lob" ? (
            <LobLink
              text={formattedValue as string}
              contentUrl={`/api/archives/${encodeURIComponent(archiveId)}/schemas/${schemaIndex}/tables/${tableIndex}/rows/${row.id}/columns/${c}/content`}
            />
          ) : (
            (formattedValue as string)
          ),
      })),
    [table.data, archiveId, schemaIndex, tableIndex, t],
  );
  const gridRows = useMemo<GridRow[]>(
    () =>
      (rows.data?.rows ?? []).map((row) => ({
        id: row.row ?? 0,
        ...Object.fromEntries(
          (row.cells ?? []).map((cell, c) => [`c${c}`, cell]),
        ),
      })),
    [rows.data],
  );

  // scrolls to a new match once its page's rows are shown, not to the previous page's rows, and not again when
  // the rows are reloaded (D7)
  const scrolledTo = useRef<Match | null>(null);
  useEffect(() => {
    if (
      !match ||
      scrolledTo.current === match ||
      !gridRows.some((row) => row.id === match.row)
    ) {
      return;
    }
    // the grid measures a new page's rows a frame after it gets them, and gives its content their height only
    // when it renders again: before, the browser would keep the scroll position at the top
    let frames = 0;
    let request = 0;
    const scroll = () => {
      const { positions, currentPageTotalHeight } =
        gridRowsMetaSelector(apiRef);
      const scroller = apiRef.current?.rootElementRef?.current?.querySelector(
        `.${gridClasses.virtualScroller}`,
      );
      if (
        positions.length > 0 &&
        scroller &&
        scroller.scrollHeight >= currentPageTotalHeight
      ) {
        scrolledTo.current = match;
        // with server-side paging, the grid counts rows from the table's first row
        apiRef.current?.scrollToIndexes({
          rowIndex: match.row,
          colIndex: match.column,
        });
      } else if (++frames < MAX_SCROLL_FRAMES) {
        request = requestAnimationFrame(scroll);
      }
    };
    scroll();
    return () => cancelAnimationFrame(request);
  }, [match, gridRows, apiRef]);

  function showPage(target: number) {
    setSearchParams((params) => {
      params.set("page", String(target));
      return params;
    });
  }

  function showMatch(found: Match | null) {
    setMatch(found);
    const target = found ? Math.floor(found.row / PAGE_SIZE) + 1 : page;
    // a match on the page already shown must not add a browser history entry
    if (target !== page) {
      showPage(target);
    }
  }

  return (
    <>
      {/* "Records" above the table's name, as "Table" above it on the table page */}
      <PaneTitle kind={t("archive.records.title")}>
        {table.data?.name}
      </PaneTitle>
      <Typography variant="body2" sx={{ mb: 1 }}>
        {t("tableContainer.labelNumberOfRows")}:{" "}
        <span data-testid="row-count">{table.data?.rows}</span>
      </Typography>
      <TableSearch
        archiveId={archiveId}
        schemaIndex={schemaIndex}
        tableIndex={tableIndex}
        page={page}
        pageSize={PAGE_SIZE}
        total={table.data?.rows ?? 0}
        columnNames={columnNames}
        onMatch={showMatch}
      />
      <DataGrid
        // fills the content pane below the title and search and scrolls its rows inside, so the
        // column headers and the paging stay visible
        sx={{
          flex: 1,
          minHeight: 300,
          [`& .${MATCH_ROW_CLASS}`]: {
            backgroundColor: (theme) =>
              alpha(
                theme.palette.primary.main,
                theme.palette.action.selectedOpacity,
              ),
          },
          [`& .${MATCH_CLASS}`]: {
            outline: (theme) => `2px solid ${theme.palette.primary.main}`,
            outlineOffset: "-2px",
          },
        }}
        apiRef={apiRef}
        rows={gridRows}
        columns={columns}
        loading={rows.isLoading}
        paginationMode="server"
        rowCount={table.data?.rows ?? 0}
        paginationModel={{ page: page - 1, pageSize: PAGE_SIZE }}
        onPaginationModelChange={(model) => showPage(model.page + 1)}
        pageSizeOptions={[PAGE_SIZE]}
        localeText={gridLocaleText(i18n.language)}
        disableColumnSorting
        disableColumnFilter
        disableColumnMenu
        disableRowSelectionOnClick
        // the search match's row is highlighted, not selected: the grid would copy a selected row on Ctrl+C
        getRowClassName={({ id }) =>
          match && id === match.row ? MATCH_ROW_CLASS : ""
        }
        // and its matching cell is outlined
        getCellClassName={({ id, field }) =>
          match && id === match.row && field === `c${match.column}`
            ? MATCH_CLASS
            : ""
        }
        // jsdom has no layout, so a virtualized grid would render no rows there (design D12)
        disableVirtualization={import.meta.env.MODE === "test"}
      />
    </>
  );
}

/**
 * The text a cell shows and Ctrl+C copies, the column's formatted value: a shortened text with its "…", a large
 * object as its size.
 */
function shownText(cell: CellDto | undefined, t: TFunction): string {
  switch (cell?.type) {
    case "text":
      return cell.truncated ? `${cell.value}…` : (cell.value ?? "");
    case "lob":
      return t("archive.lob.size", { size: cell.length ?? 0 });
    default:
      return "";
  }
}

/** A large-object cell: its size text as the link that downloads it. */
function LobLink({ text, contentUrl }: { text: string; contentUrl: string }) {
  const { t } = useTranslation();
  return (
    <Link href={contentUrl} download aria-label={t("archive.lob.download")}>
      {text}
    </Link>
  );
}
