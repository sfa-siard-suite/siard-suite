import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import { useTranslation } from "react-i18next";
import type { Change } from "./draft";
import type { Lost } from "./ArchiveEditor";
import { ValueList } from "./ValueList";

/**
 * Shown instead of the archive once a save lost it (design D16): what happened and every unsaved change, as text
 * that can be selected and copied. Built from the draft alone, with no request.
 */
export function LostArchive({
  kind,
  changes,
}: {
  kind: Lost;
  changes: Change[];
}) {
  const { t } = useTranslation();
  return (
    <Box
      sx={{
        flex: 1,
        minHeight: 0,
        overflow: "auto",
        px: { xs: 3, sm: 6.25 },
        py: 3,
      }}
    >
      <Alert severity={kind === "damaged" ? "error" : "warning"}>
        {t(`archive.edit.lost.${kind}`)}
      </Alert>
      <ValueList
        title={t("archive.edit.lost.changes")}
        values={changes.map((change) => ({
          key: `${change.path}#${change.field}`,
          label: [...change.location, change.label].join(" > "),
          value: change.value,
        }))}
      />
    </Box>
  );
}
