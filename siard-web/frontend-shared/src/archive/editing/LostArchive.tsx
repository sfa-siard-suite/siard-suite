import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTranslation } from "react-i18next";
import type { Change } from "./draft";
import type { Lost } from "./ArchiveEditor";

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
      <Typography variant="h6" component="h2" sx={{ mt: 3, mb: 1 }}>
        {t("archive.edit.lost.changes")}
      </Typography>
      <Box
        component="dl"
        aria-label={t("archive.edit.lost.changes")}
        sx={{ m: 0, userSelect: "text" }}
      >
        {changes.map((change) => (
          <Box key={`${change.path}#${change.field}`} sx={{ mb: 2 }}>
            <Typography component="dt" variant="subtitle2">
              {[...change.location, change.label].join(" > ")}
            </Typography>
            <Typography
              component="dd"
              variant="body2"
              sx={{ m: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
            >
              {change.value}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
