import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { useTranslation } from "react-i18next";
import { gridLocaleText } from "./gridLocale";

/** A column of a metadata grid: the field of the API's entry and its translated header. */
export interface MetadataColumn {
  field: string;
  headerName: string;
}

/**
 * A complete list of archive metadata (users, types, attributes, ...), read-only, in a data grid
 * with the grid's own quick filter (design: the grid's default quick filter): the whole list is in
 * the browser, so filtering needs no request. Named like `MetadataField`; the title is the caller's.
 * Values are shown as given, so the caller formats them (e.g. a missing value as empty) and the filter
 * matches what is shown.
 */
export function MetadataGrid({
  columns,
  entries,
  loading,
  label,
}: {
  columns: MetadataColumn[];
  entries: object[] | undefined;
  loading: boolean;
  /** The grid's accessible name, e.g. its title. */
  label: string;
}) {
  const { i18n } = useTranslation();
  const gridColumns: GridColDef[] = columns.map((column) => ({
    ...column,
    flex: 1,
    minWidth: 120,
  }));
  const rows = (entries ?? []).map((entry, index) => ({ id: index, ...entry }));
  return (
    <DataGrid
      aria-label={label}
      // fills the content pane below the title, like the table rows' grid
      sx={{ flex: 1, minHeight: 300 }}
      rows={rows}
      columns={gridColumns}
      loading={loading}
      localeText={gridLocaleText(i18n.language)}
      // only the quick filter in the toolbar: no column, filter, density or export buttons
      showToolbar
      disableColumnSelector
      disableDensitySelector
      disableColumnFilter
      disableColumnMenu
      disableColumnSorting
      disableRowSelectionOnClick
      slotProps={{
        toolbar: {
          csvOptions: { disableToolbarButton: true },
          printOptions: { disableToolbarButton: true },
        },
      }}
      // jsdom has no layout, so a virtualized grid would render no rows there (design D12)
      disableVirtualization={import.meta.env.MODE === "test"}
    />
  );
}
