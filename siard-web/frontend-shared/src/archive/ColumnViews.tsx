import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { MetadataField, MetadataFieldGroup } from "./MetadataField";
import { displayValue } from "./metadataValue";
import { PaneTitle } from "./PaneTitle";
import { useSchema } from "./SchemaView";

const EDITABLE: readonly string[] = ["mimeType", "description"];

/** The column's fields in the desktop column form's order, without its name: the heading shows it. */
export const COLUMN_FIELDS = [
  "position",
  "lobFolder",
  "mimeType",
  "type",
  "typeSchema",
  "typeName",
  "typeOriginal",
  "nullable",
  "defaultValue",
  "cardinality",
  "description",
] as const;

/**
 * One column of a table or view with all its fields, as the desktop's column form, read from its
 * table's or view's response (design: column page). The LOB folder is shown as the archive stores
 * it and never opened.
 */
export function ColumnView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const params = useParams();
  const s = Number(params.s);
  const onTable = params.t !== undefined;
  const table = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}/tables/{t}",
    { params: { path: { archiveId, s, t: Number(params.t) } } },
    { enabled: onTable },
  );
  const view = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}/views/{v}",
    { params: { path: { archiveId, s, v: Number(params.v) } } },
    { enabled: !onTable },
  );
  useReportError(table.error);
  useReportError(view.error);
  const schemaName = useSchema(archiveId).data?.name ?? "";
  const parent = onTable ? table.data : view.data;
  const parentPath = onTable
    ? `/schemas/${s}/tables/${params.t}`
    : `/schemas/${s}/views/${params.v}`;
  const columns = parent?.columns;
  const data = columns?.[Number(params.c)];
  if (!data) {
    return null;
  }
  return (
    <>
      <PaneTitle kind={t("archive.kind.column")}>{data.name}</PaneTitle>
      <MetadataFieldGroup>
        {COLUMN_FIELDS.map((field) => (
          <MetadataField
            key={field}
            label={t(`archive.column.field.${field}`)}
            value={displayValue(data[field], t)}
            edit={
              EDITABLE.includes(field)
                ? {
                    path: `${parentPath}/columns/${params.c}`,
                    field,
                    location: [schemaName, parent?.name ?? "", data.name ?? ""],
                  }
                : undefined
            }
          />
        ))}
      </MetadataFieldGroup>
    </>
  );
}
