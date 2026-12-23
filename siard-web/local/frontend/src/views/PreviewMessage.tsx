import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import { useTranslation } from "react-i18next";
import type { ShownPreview } from "./useDatabasePreview";

/** A preview that is not ready: its progress, its failure or why it is not available. */
export default function PreviewMessage({
  preview,
}: {
  preview: Exclude<ShownPreview, { state: "ready" }>;
}) {
  const { t } = useTranslation();
  switch (preview.state) {
    case "loading":
      return (
        <Box sx={{ display: "grid", gap: 1 }}>
          <Typography>{t("databasePreview.loading")}</Typography>
          <LinearProgress
            variant="determinate"
            value={preview.percent}
            aria-label={t("databasePreview.progress")}
          />
        </Box>
      );
    case "failed":
      return (
        <Alert severity="error">
          {t(`databasePreview.problem.${preview.problem}`)}
        </Alert>
      );
    case "session":
      return <Alert severity="warning">{t("session.missing")}</Alert>;
    default:
      // cancelled elsewhere, closed or unknown
      return <Alert severity="warning">{t("databasePreview.gone")}</Alert>;
  }
}
