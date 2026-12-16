import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { MetadataField, MetadataFieldGroup } from "./MetadataField";
import { MetadataGrid } from "./MetadataGrid";
import { displayed, displayValue } from "./metadataValue";
import { PaneTitle, SectionTitle } from "./PaneTitle";
import { GroupOverview, useSchema } from "./SchemaView";

/** A type's fields; its page leaves out the name, which its heading shows. */
export const TYPE_FIELDS = [
  "category",
  "instantiable",
  "final",
  "base",
  "description",
] as const;

/** The type's fields, then its number of attributes (design: not in the desktop's types table). */
const OVERVIEW_COLUMNS = ["name", ...TYPE_FIELDS, "attributeCount"] as const;

/** An attribute's fields, without its name: the heading shows it. */
export const ATTRIBUTE_FIELDS = [
  "position",
  "type",
  "typeSchema",
  "typeName",
  "typeOriginal",
  "nullable",
  "defaultValue",
  "cardinality",
  "description",
] as const;

/** The schema's user-defined types, as the desktop's types table. */
export function TypesView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  return (
    <GroupOverview
      archiveId={archiveId}
      kind="types"
      title={t("archive.types.title")}
      columns={OVERVIEW_COLUMNS.map((field) => ({
        field,
        headerName: t(`archive.types.column.${field}`),
      }))}
    />
  );
}

/** The type and its attributes: what its own request returns. */
function useType(archiveId: string) {
  const params = useParams();
  const type = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}/types/{t}",
    {
      params: {
        path: { archiveId, s: Number(params.s), t: Number(params.t) },
      },
    },
  );
  useReportError(type.error);
  const schemaName = useSchema(archiveId).data?.name ?? "";
  return {
    type,
    attribute: Number(params.a),
    path: `/schemas/${params.s}/types/${params.t}`,
    schemaName,
  };
}

/**
 * A user-defined type: its fields and its attributes, as the desktop's type form. Also the page
 * of its "Attributes (n)" node, as the desktop's "Parameters (n)" node shows its routine.
 */
export function TypeView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const { type, path, schemaName } = useType(archiveId);
  const data = type.data;
  if (!data) {
    return null;
  }
  const attributesTitle = t("archive.type.attributes");
  return (
    <>
      <PaneTitle kind={t("archive.kind.type")}>{data.name}</PaneTitle>
      <MetadataFieldGroup>
        {TYPE_FIELDS.map((field) => (
          <MetadataField
            key={field}
            label={t(`archive.type.field.${field}`)}
            value={displayValue(data[field], t)}
            edit={
              field === "description"
                ? { path, field, location: [schemaName, data.name ?? ""] }
                : undefined
            }
          />
        ))}
      </MetadataFieldGroup>
      <SectionTitle>{attributesTitle}</SectionTitle>
      <MetadataGrid
        columns={(["name", "type", "cardinality"] as const).map((field) => ({
          field,
          headerName: t(`archive.attribute.column.${field}`),
        }))}
        entries={displayed(data.attributes, t)}
        loading={false}
        label={attributesTitle}
      />
    </>
  );
}

/** One attribute of a user-defined type with all its fields, as the desktop's attribute form. */
export function AttributeView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const { type, attribute, path, schemaName } = useType(archiveId);
  const data = type.data?.attributes?.[attribute];
  if (!data) {
    return null;
  }
  return (
    <>
      <PaneTitle kind={t("archive.kind.attribute")}>{data.name}</PaneTitle>
      <MetadataFieldGroup>
        {ATTRIBUTE_FIELDS.map((field) => (
          <MetadataField
            key={field}
            label={t(`archive.attribute.field.${field}`)}
            value={displayValue(data[field], t)}
            edit={
              field === "description"
                ? {
                    path: `${path}/attributes/${attribute}`,
                    field,
                    location: [
                      schemaName,
                      type.data?.name ?? "",
                      data.name ?? "",
                    ],
                  }
                : undefined
            }
          />
        ))}
      </MetadataFieldGroup>
    </>
  );
}
