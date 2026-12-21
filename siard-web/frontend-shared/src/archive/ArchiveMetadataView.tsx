import Stack from "@mui/material/Stack";
import { useTranslation } from "react-i18next";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { MetadataField, MetadataFieldGroup } from "./MetadataField";
import { PaneTitle } from "./PaneTitle";

/**
 * The metadata fields in the order and the two groups of the desktop app's metadata form: the
 * source database, then the archive's description.
 */
export const GROUPS = [
  ["version", "dbName", "databaseProduct", "connection", "databaseUser"],
  [
    "description",
    "dataOwner",
    "dataOriginTimespan",
    "archivalDate",
    "archiver",
    "archiverContact",
    "lobFolder",
  ],
] as const;

type Field = (typeof GROUPS)[number][number];

/** The fields the user may edit (design D3 of edit-archive-metadata). */
const EDITABLE: readonly Field[] = [
  "dbName",
  "description",
  "dataOwner",
  "dataOriginTimespan",
  "archiver",
  "archiverContact",
];

/**
 * The archive's database metadata: the browse views' start page, editable where the host enables it. Laid out like the
 * desktop app's form (a label above a framed value), but the values are text, not input fields.
 */
export function ArchiveMetadataView({ archiveId }: { archiveId: string }) {
  const { t, i18n } = useTranslation();
  const archive = coreApi.useQuery("get", "/api/archives/{archiveId}", {
    params: { path: { archiveId } },
  });
  useReportError(archive.error);
  const data = archive.data;
  if (!data) {
    return null;
  }
  const value = (field: Field) =>
    field === "archivalDate"
      ? formatDate(data.archivalDate, i18n.language)
      : (data[field] ?? "");
  return (
    <>
      <PaneTitle>{t("archive.metadata.title")}</PaneTitle>
      <Stack
        component="section"
        aria-label={t("archive.metadata.title")}
        spacing={5}
      >
        {GROUPS.map((group) => (
          <MetadataFieldGroup key={group[0]}>
            {group.map((field) => (
              <MetadataField
                key={field}
                label={t(`archive.metadata.${field}`)}
                value={value(field)}
                edit={
                  EDITABLE.includes(field)
                    ? { path: "", field, location: [data.dbName ?? ""] }
                    : undefined
                }
              />
            ))}
          </MetadataFieldGroup>
        ))}
      </Stack>
    </>
  );
}

// an ISO date (yyyy-mm-dd) as a calendar date in the interface language, without a time zone shift
function formatDate(date: string | null | undefined, language: string) {
  const parts = date?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!parts) {
    return date ?? "";
  }
  return new Intl.DateTimeFormat(language, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(
    new Date(
      Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])),
    ),
  );
}
