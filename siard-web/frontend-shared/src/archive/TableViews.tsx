import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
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

const OVERVIEW_COLUMNS = ["row", "name", "columnCount", "rows"] as const;

/** The schema's tables, as the desktop's schema overview with its row number. */
export function TablesView({
  archiveId,
  structureOnly = false,
}: {
  archiveId: string;
  structureOnly?: boolean;
}) {
  const { t } = useTranslation();
  const fields = structureOnly
    ? OVERVIEW_COLUMNS.filter((field) => field !== "rows")
    : OVERVIEW_COLUMNS;
  return (
    <GroupOverview
      archiveId={archiveId}
      kind="tables"
      title={t("tableContainer.title.tables")}
      columns={fields.map((field) => ({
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
export function TableView({
  archiveId,
  structureOnly = false,
}: {
  archiveId: string;
  /** Leaves out the number of records, for an archive without table data. */
  structureOnly?: boolean;
}) {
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
        {TABLE_FIELDS.filter((field) => !structureOnly || field !== "rows").map(
          (field) => (
            <MetadataField
              key={field}
              label={t(TABLE_LABELS[field])}
              value={displayValue(data[field], t)}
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
          ),
        )}
      </MetadataFieldGroup>
      <SectionTitle>{columnsTitle}</SectionTitle>
      <MetadataGrid
        columns={COLUMN_FIELDS.map((field) => ({
          field,
          headerName: t(`archive.column.header.${field}`),
        }))}
        entries={displayed(data.columns, t)}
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
          offset: String((page - 1) * PAGE_SIZE),
          limit: String(PAGE_SIZE),
        },
      },
    },
  );
  useReportError(table.error);
  useReportError(rows.error);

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
        renderCell: ({ value, row }) => (
          <Cell
            cell={value as CellDto | undefined}
            contentUrl={`/api/archives/${encodeURIComponent(archiveId)}/schemas/${schemaIndex}/tables/${tableIndex}/rows/${row.id}/columns/${c}/content`}
          />
        ),
      })),
    [table.data, archiveId, schemaIndex, tableIndex],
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

  function showPage(target: number) {
    setSearchParams((params) => {
      params.set("page", String(target));
      return params;
    });
  }

  function showMatch(found: Match | null) {
    setMatch(found);
    if (found) {
      showPage(Math.floor(found.row / PAGE_SIZE) + 1);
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
      <TableSearch path={path} match={match} onMatch={showMatch} />
      <DataGrid
        // fills the content pane below the title and search and scrolls its rows inside, so the
        // column headers and the paging stay visible
        sx={{ flex: 1, minHeight: 300 }}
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
        // the search match is marked as the selected row
        rowSelectionModel={{
          type: "include",
          ids: new Set(match ? [match.row] : []),
        }}
        // jsdom has no layout, so a virtualized grid would render no rows there (design D12)
        disableVirtualization={import.meta.env.MODE === "test"}
      />
    </>
  );
}

function Cell({
  cell,
  contentUrl,
}: {
  cell: CellDto | undefined;
  contentUrl: string;
}) {
  const { t } = useTranslation();
  switch (cell?.type) {
    case "text":
      return <>{cell.truncated ? `${cell.value}…` : cell.value}</>;
    case "lob":
      return (
        <Link href={contentUrl} download aria-label={t("archive.lob.download")}>
          {t("archive.lob.size", { size: cell.length ?? 0 })}
        </Link>
      );
    default:
      return null;
  }
}
