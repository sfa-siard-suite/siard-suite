import Typography from "@mui/material/Typography";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { MetadataField, MetadataFieldGroup } from "./MetadataField";
import { MetadataGrid } from "./MetadataGrid";
import { PaneTitle } from "./PaneTitle";

/** A metadata value as text: empty when missing, Yes/No for a boolean (design: booleans as Yes/No). */
export function displayValue(value: unknown, t: TFunction): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "boolean") {
    return t(`archive.boolean.${value}`);
  }
  return String(value);
}

/** The entries with each field as shown, so the grid's filter matches what the user sees. */
export function displayed(
  entries: object[] | undefined,
  t: TFunction,
): Record<string, string>[] | undefined {
  return entries?.map((entry) =>
    Object.fromEntries(
      Object.entries(entry).map(([field, value]) => [
        field,
        displayValue(value, t),
      ]),
    ),
  );
}

/** A heading for a grid below a page's fields, e.g. "Attributes". */
export function SectionTitle({ children }: { children: string }) {
  return (
    <Typography variant="subtitle1" component="h3" sx={{ mt: 4, mb: 1 }}>
      {children}
    </Typography>
  );
}

const TYPE_FIELDS = [
  "name",
  "category",
  "instantiable",
  "final",
  "base",
  "description",
] as const;

const ATTRIBUTE_FIELDS = [
  "name",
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
  const s = Number(useParams().s);
  // the same request as the tree's, so it comes from the cache
  const schema = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}",
    { params: { path: { archiveId, s } } },
  );
  useReportError(schema.error);
  const title = t("archive.types.title");
  return (
    <>
      <PaneTitle>{title}</PaneTitle>
      <MetadataGrid
        columns={TYPE_FIELDS.map((field) => ({
          field,
          headerName: t(`archive.types.column.${field}`),
        }))}
        entries={displayed(schema.data?.types, t)}
        loading={schema.isLoading}
        label={title}
      />
    </>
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
  return { type, attribute: Number(params.a) };
}

/**
 * A user-defined type: its fields and its attributes, as the desktop's type form. Also the page
 * of its "Attributes (n)" node, as the desktop's "Parameters (n)" node shows its routine.
 */
export function TypeView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const { type } = useType(archiveId);
  const data = type.data;
  if (!data) {
    return null;
  }
  const attributesTitle = t("archive.type.attributes");
  return (
    <>
      <PaneTitle>{data.name}</PaneTitle>
      <MetadataFieldGroup>
        {TYPE_FIELDS.map((field) => (
          <MetadataField
            key={field}
            label={t(`archive.type.field.${field}`)}
            value={displayValue(data[field], t)}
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
  const { type, attribute } = useType(archiveId);
  const data = type.data?.attributes?.[attribute];
  if (!data) {
    return null;
  }
  return (
    <>
      <PaneTitle>{data.name}</PaneTitle>
      <MetadataFieldGroup>
        {ATTRIBUTE_FIELDS.map((field) => (
          <MetadataField
            key={field}
            label={t(`archive.attribute.field.${field}`)}
            value={displayValue(data[field], t)}
          />
        ))}
      </MetadataFieldGroup>
    </>
  );
}
