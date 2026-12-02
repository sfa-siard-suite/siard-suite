import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { useTranslation } from "react-i18next";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { gridLocaleText } from "./gridLocale";
import { PaneTitle } from "./PaneTitle";

type ColumnLabel =
  | "userName"
  | "roleName"
  | "description"
  | "admin"
  | "type"
  | "object"
  | "grantor"
  | "grantee"
  | "option";

/** A column of an access list: the field of the API's entry and the key of its label. */
interface AccessColumn {
  field: string;
  label: ColumnLabel;
}

const USER_COLUMNS: AccessColumn[] = [
  { field: "name", label: "userName" },
  { field: "description", label: "description" },
];

const ROLE_COLUMNS: AccessColumn[] = [
  { field: "name", label: "roleName" },
  { field: "admin", label: "admin" },
  { field: "description", label: "description" },
];

const PRIVILEGE_COLUMNS: AccessColumn[] = [
  { field: "type", label: "type" },
  { field: "object", label: "object" },
  { field: "grantor", label: "grantor" },
  { field: "grantee", label: "grantee" },
  { field: "option", label: "option" },
  { field: "description", label: "description" },
];

/** The archive's users, as the desktop's users table. */
export function UsersView({ archiveId }: { archiveId: string }) {
  const users = coreApi.useQuery("get", "/api/archives/{archiveId}/users", {
    params: { path: { archiveId } },
  });
  useReportError(users.error);
  return (
    <AccessListView
      kind="users"
      columns={USER_COLUMNS}
      entries={users.data}
      loading={users.isLoading}
    />
  );
}

/** The archive's roles: not shown by the desktop (design: roles beyond the desktop). */
export function RolesView({ archiveId }: { archiveId: string }) {
  const roles = coreApi.useQuery("get", "/api/archives/{archiveId}/roles", {
    params: { path: { archiveId } },
  });
  useReportError(roles.error);
  return (
    <AccessListView
      kind="roles"
      columns={ROLE_COLUMNS}
      entries={roles.data}
      loading={roles.isLoading}
    />
  );
}

/** The archive's privileges, as the desktop's privileges table. */
export function PrivilegesView({ archiveId }: { archiveId: string }) {
  const privileges = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/privileges",
    { params: { path: { archiveId } } },
  );
  useReportError(privileges.error);
  return (
    <AccessListView
      kind="privileges"
      columns={PRIVILEGE_COLUMNS}
      entries={privileges.data}
      loading={privileges.isLoading}
    />
  );
}

/**
 * A complete access list, read-only, in a data grid with the grid's own quick filter (design: the
 * grid's default quick filter): the whole list is in the browser, so filtering needs no request.
 */
function AccessListView({
  kind,
  columns,
  entries,
  loading,
}: {
  kind: "users" | "roles" | "privileges";
  columns: AccessColumn[];
  entries: object[] | undefined;
  loading: boolean;
}) {
  const { t, i18n } = useTranslation();
  const gridColumns: GridColDef[] = columns.map((column) => ({
    field: column.field,
    headerName: t(`archive.access.column.${column.label}`),
    flex: 1,
    minWidth: 120,
  }));
  const rows = (entries ?? []).map((entry, index) => ({ id: index, ...entry }));
  return (
    <>
      <PaneTitle>{t(`archive.access.${kind}.title`)}</PaneTitle>
      <DataGrid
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
    </>
  );
}
