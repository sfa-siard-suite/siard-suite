import Alert from "@mui/material/Alert";
import { useTranslation } from "react-i18next";
import { ValueList } from "@siard-web/shared";
import type { MetadataDraft } from "../wizard/MetadataDraftContext";

const TEXTS = [
  "description",
  "dataOwner",
  "dataOriginTimespan",
  "archiver",
  "archiverContact",
  "lobFolder",
] as const;

/**
 * Shown instead of the metadata form once its preview was closed: every value the user entered or
 * changed, for copying (add-archive-metadata-step design D10). Built from the draft alone.
 */
export default function LostMetadataDraft({ draft }: { draft: MetadataDraft }) {
  const { t } = useTranslation();
  const values = TEXTS.flatMap((key) => {
    const value = draft[key];
    return value === undefined
      ? []
      : [
          {
            key: key as string,
            label: t(`archiveMetadata.${key}`),
            // only the folder can be null: next to the archive file
            value: value ?? t("archiveMetadata.nextToArchive"),
          },
        ];
  });
  if (draft.viewsAsTables) {
    values.push({
      key: "viewsAsTables",
      label: t("archiveMetadata.viewsAsTables"),
      value: t("archiveMetadata.selected"),
    });
  }
  return (
    <>
      <Alert severity="warning">{t("archiveMetadata.previewClosed")}</Alert>
      <ValueList title={t("archiveMetadata.enteredValues")} values={values} />
    </>
  );
}
