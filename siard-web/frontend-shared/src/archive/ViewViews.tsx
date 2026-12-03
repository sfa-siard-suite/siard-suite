import { useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { MetadataField, MetadataFieldGroup } from "./MetadataField";
import { PaneTitle, SectionTitle } from "./PaneTitle";
import { MetadataGrid } from "./MetadataGrid";
import { displayed, displayValue } from "./metadataValue";
import { SchemaFields } from "./SchemaFields";
import { useSchema } from "./SchemaView";

const OVERVIEW_COLUMNS = ["row", "name", "columnCount", "rows"] as const;

/** The schema's views, as the desktop's views overview with its row number. */
export function ViewsView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const schema = useSchema(archiveId);
  const title = t("tableContainer.title.views");
  return (
    <>
      <PaneTitle>{title}</PaneTitle>
      <SchemaFields schema={schema.data} />
      <MetadataGrid
        columns={OVERVIEW_COLUMNS.map((field) => ({
          field,
          headerName: t(`archive.views.column.${field}`),
        }))}
        // a row count the archive does not state is null and shown empty
        entries={displayed(
          schema.data?.views.map((entry, index) => ({
            row: index + 1,
            ...entry,
          })),
          t,
        )}
        loading={schema.isLoading}
        label={title}
      />
    </>
  );
}

/** The view's fields in the desktop's order; both queries are code. */
const VIEW_FIELDS = [
  "name",
  "queryOriginal",
  "query",
  "rows",
  "description",
] as const;

const CODE_FIELDS: readonly string[] = ["queryOriginal", "query"];

const COLUMN_FIELDS = ["position", "name", "type", "cardinality"] as const;

/**
 * A view: its fields and a grid of its columns, as the desktop's view form. A SIARD archive stores
 * no records of a view, so unlike a table's page there are no records to page through.
 */
export function ViewView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const { s, v } = useParams();
  const view = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}/views/{v}",
    {
      params: { path: { archiveId, s: Number(s), v: Number(v) } },
    },
  );
  useReportError(view.error);
  const data = view.data;
  if (!data) {
    return null;
  }
  const columnsTitle = t("tableContainer.title.columns");
  return (
    <>
      <PaneTitle kind={t("archive.kind.view")}>{data.name}</PaneTitle>
      <MetadataFieldGroup>
        {VIEW_FIELDS.map((field) => (
          <MetadataField
            key={field}
            label={t(`archive.view.field.${field}`)}
            value={displayValue(data[field], t)}
            code={CODE_FIELDS.includes(field)}
          />
        ))}
      </MetadataFieldGroup>
      <SectionTitle>{columnsTitle}</SectionTitle>
      <MetadataGrid
        columns={COLUMN_FIELDS.map((field) => ({
          field,
          headerName: t(`archive.view.column.${field}`),
        }))}
        entries={displayed(data.columns, t)}
        loading={false}
        label={columnsTitle}
      />
    </>
  );
}
