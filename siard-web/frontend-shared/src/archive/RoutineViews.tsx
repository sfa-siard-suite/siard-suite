import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { MetadataField, MetadataFieldGroup } from "./MetadataField";
import { MetadataGrid } from "./MetadataGrid";
import { displayed, displayValue } from "./metadataValue";
import { PaneTitle, SectionTitle } from "./PaneTitle";
import { GroupOverview, useSchema } from "./SchemaView";

const OVERVIEW_COLUMNS = [
  "row",
  "name",
  "specificName",
  "characteristics",
  "returnType",
  "parameterCount",
] as const;

/** The routine's fields in the desktop's order, without its name (the heading); source and body are code. */
export const ROUTINE_FIELDS = [
  "specificName",
  "source",
  "body",
  "characteristics",
  "returnType",
  "description",
] as const;

const CODE_FIELDS: readonly string[] = ["source", "body"];

const EDITABLE: readonly string[] = ["body", "description"];

/** A parameter's fields, without its name: the heading shows it. */
export const PARAMETER_FIELDS = [
  "position",
  "mode",
  "type",
  "typeSchema",
  "typeName",
  "typeOriginal",
  "cardinality",
  "description",
] as const;

/** The schema's routines, as the desktop's routines table with its row number. */
export function RoutinesView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  return (
    <GroupOverview
      archiveId={archiveId}
      kind="routines"
      title={t("archive.routines.title")}
      columns={OVERVIEW_COLUMNS.map((field) => ({
        field,
        headerName: t(`archive.routines.column.${field}`),
      }))}
    />
  );
}

/** The routine and its parameters: what its own request returns. */
function useRoutine(archiveId: string) {
  const params = useParams();
  const routine = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}/routines/{r}",
    {
      params: {
        path: { archiveId, s: Number(params.s), r: Number(params.r) },
      },
    },
  );
  useReportError(routine.error);
  const schemaName = useSchema(archiveId).data?.name ?? "";
  return {
    routine,
    parameter: Number(params.p),
    path: `/schemas/${params.s}/routines/${params.r}`,
    schemaName,
  };
}

/**
 * A routine: its fields and its parameters, as the desktop's routine form. Also the page of its
 * "Parameters (n)" node, as in the desktop.
 */
export function RoutineView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const { routine, path, schemaName } = useRoutine(archiveId);
  const data = routine.data;
  if (!data) {
    return null;
  }
  const parametersTitle = t("archive.routine.parameters");
  return (
    <>
      <PaneTitle kind={t("archive.kind.routine")}>{data.name}</PaneTitle>
      <MetadataFieldGroup>
        {ROUTINE_FIELDS.map((field) => (
          <MetadataField
            key={field}
            label={t(`archive.routine.field.${field}`)}
            value={displayValue(data[field], t)}
            code={CODE_FIELDS.includes(field)}
            edit={
              EDITABLE.includes(field)
                ? { path, field, location: [schemaName, data.name ?? ""] }
                : undefined
            }
          />
        ))}
      </MetadataFieldGroup>
      <SectionTitle>{parametersTitle}</SectionTitle>
      <MetadataGrid
        columns={(
          ["position", "name", "mode", "type", "cardinality"] as const
        ).map((field) => ({
          field,
          headerName: t(`archive.parameter.column.${field}`),
        }))}
        entries={displayed(data.parameters, t)}
        loading={false}
        label={parametersTitle}
      />
    </>
  );
}

/** One parameter of a routine with all its fields, as the desktop's parameter form. */
export function ParameterView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const { routine, parameter, path, schemaName } = useRoutine(archiveId);
  const data = routine.data?.parameters[parameter];
  if (!data) {
    return null;
  }
  return (
    <>
      <PaneTitle kind={t("archive.kind.parameter")}>{data.name}</PaneTitle>
      <MetadataFieldGroup>
        {PARAMETER_FIELDS.map((field) => (
          <MetadataField
            key={field}
            label={t(`archive.parameter.field.${field}`)}
            value={displayValue(data[field], t)}
            edit={
              field === "description"
                ? {
                    path: `${path}/parameters/${parameter}`,
                    field,
                    location: [
                      schemaName,
                      routine.data?.name ?? "",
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
