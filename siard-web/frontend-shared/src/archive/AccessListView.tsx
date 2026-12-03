import { useTranslation } from "react-i18next";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { MetadataGrid } from "./MetadataGrid";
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

/** A complete access list under its title. */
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
  const { t } = useTranslation();
  const title = t(`archive.access.${kind}.title`);
  return (
    <>
      <PaneTitle>{title}</PaneTitle>
      <MetadataGrid
        columns={columns.map((column) => ({
          field: column.field,
          headerName: t(`archive.access.column.${column.label}`),
        }))}
        entries={entries}
        loading={loading}
        label={title}
      />
    </>
  );
}
