import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { $api, fetchClient, isUnauthorized } from "../api/client";

/**
 * The current run's log file (add-local-web-log-file design D5): its last lines, laid out like
 * the About page, with Refresh, Download and Show in file browser.
 */
export default function LogView() {
  const { t } = useTranslation();
  const { data, error, isPending, refetch } = $api.useQuery("get", "/api/log");
  const [revealFailed, setRevealFailed] = useState(false);

  if (isPending) {
    return <LinearProgress />;
  }
  if (error || !data) {
    return isUnauthorized(error) ? (
      <Alert severity="warning">{t("session.missing")}</Alert>
    ) : (
      <Alert severity="error">{t("log.loadError")}</Alert>
    );
  }

  const reveal = async () => {
    setRevealFailed(false);
    try {
      await fetchClient.POST("/api/files/reveal", {
        body: { path: data.path },
      });
    } catch {
      setRevealFailed(true);
    }
  };

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        {t("log.title")}
      </Typography>
      <Typography sx={{ overflowWrap: "anywhere" }}>{data.fileName}</Typography>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
        <Button variant="outlined" onClick={() => void refetch()}>
          {t("log.refresh")}
        </Button>
        <Button
          variant="outlined"
          href="/api/log/file"
          download={data.fileName}
        >
          {t("log.download")}
        </Button>
        <Button variant="outlined" onClick={() => void reveal()}>
          {t("fileChooser.reveal")}
        </Button>
      </Stack>
      {revealFailed && (
        <Alert severity="error">{t("fileChooser.error.revealFailed")}</Alert>
      )}
      {/* long lines scroll inside the box, so the page never scrolls sideways */}
      <Box
        component="pre"
        aria-label={t("log.title")}
        sx={{
          m: 0,
          p: 1,
          maxHeight: "60vh",
          overflow: "auto",
          fontFamily: "monospace",
          fontSize: "0.8125rem",
          bgcolor: "grey.100",
          border: 1,
          borderColor: "divider",
          borderRadius: 1,
        }}
      >
        {data.lines.join("\n")}
      </Box>
    </Stack>
  );
}
