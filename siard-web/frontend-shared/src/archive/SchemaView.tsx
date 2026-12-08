import Link from "@mui/material/Link";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import { useQueries } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, useParams } from "react-router";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { type MetadataColumn, MetadataGrid } from "./MetadataGrid";
import { displayed } from "./metadataValue";
import { PaneTitle } from "./PaneTitle";
import { SchemaFields } from "./SchemaFields";
import { GROUPS } from "./StructureTree";

/** The schema response of the schema in the address; the tree makes the same request, so it comes from the cache. */
export function useSchema(archiveId: string) {
  const s = Number(useParams().s);
  const schema = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}",
    { params: { path: { archiveId, s } } },
  );
  useReportError(schema.error);
  return schema;
}

/**
 * The overview of one of the schema's groups: the schema's fields and a grid of the group's
 * entries from the schema response, with a 1-based row number (desktop "Row") for the columns
 * that show it. A value the archive does not state is null and shown empty.
 */
export function GroupOverview({
  archiveId,
  kind,
  title,
  columns,
}: {
  archiveId: string;
  kind: (typeof GROUPS)[number];
  title: string;
  /** Translated by the caller, whose i18n keys are checked. */
  columns: MetadataColumn[];
}) {
  const { t } = useTranslation();
  const schema = useSchema(archiveId);
  const entries: object[] | undefined = schema.data?.[kind];
  return (
    <>
      <PaneTitle>{title}</PaneTitle>
      <SchemaFields schema={schema.data} />
      <MetadataGrid
        columns={columns}
        entries={displayed(
          entries?.map((entry, index) => ({ row: index + 1, ...entry })),
          t,
        )}
        loading={schema.isLoading}
        label={title}
      />
    </>
  );
}

/**
 * The schema's own page (design: schema page instead of the desktop's tables overview): its name
 * and description and a link to the overview of each group it has, in the tree's order.
 */
export function SchemaView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const schema = useSchema(archiveId);
  const data = schema.data;
  return (
    <>
      <PaneTitle kind={t("archive.kind.schema")}>{data?.name}</PaneTitle>
      <SchemaFields schema={data} withName={false} />
      {data && (
        <List dense disablePadding>
          {GROUPS.filter((kind) => data[kind].length > 0).map((kind) => (
            <ListItem key={kind} disableGutters>
              {/* relative to this page's address, schemas/:s */}
              <Link component={RouterLink} to={kind}>
                {t(`archive.structure.${kind}`, { count: data[kind].length })}
              </Link>
            </ListItem>
          ))}
        </List>
      )}
    </>
  );
}

const SCHEMAS_COLUMNS = [
  "row",
  "name",
  "description",
  "typeCount",
  "tableCount",
  "routineCount",
  "viewCount",
] as const;

/**
 * The archive's schemas: one row per schema with its counts, from the same schema requests as the tree's.
 */
export function SchemasView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const archive = coreApi.useQuery("get", "/api/archives/{archiveId}", {
    params: { path: { archiveId } },
  });
  useReportError(archive.error);
  const schemas = useQueries({
    queries: (archive.data?.schemas ?? []).map((schema) =>
      coreApi.queryOptions("get", "/api/archives/{archiveId}/schemas/{s}", {
        params: { path: { archiveId, s: schema.index ?? 0 } },
      }),
    ),
  });
  useReportError(schemas.find((schema) => schema.error)?.error);
  const title = t("tableContainer.title.schemas");
  // a schema whose request is pending shows only its row number and name
  const entries = (archive.data?.schemas ?? []).map((schema, index) => {
    const data = schemas[index]?.data;
    return {
      row: index + 1,
      name: schema.name,
      description: data?.description,
      typeCount: data?.types.length,
      tableCount: data?.tables.length,
      routineCount: data?.routines.length,
      viewCount: data?.views.length,
    };
  });
  return (
    <>
      <PaneTitle>{title}</PaneTitle>
      <MetadataGrid
        columns={SCHEMAS_COLUMNS.map((field) => ({
          field,
          headerName: t(`archive.schemas.column.${field}`),
        }))}
        entries={displayed(entries, t)}
        loading={archive.isLoading}
        label={title}
      />
    </>
  );
}
