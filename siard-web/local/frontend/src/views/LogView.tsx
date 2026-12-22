import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { $api, ApiError, fetchClient, isUnauthorized } from "../api/client";

type Message = { text: string; severity: "warning" | "error" };

/** Saves a downloaded file under its name through a temporary link. */
function save(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // after the browser has taken the file
  setTimeout(() => URL.revokeObjectURL(url));
}

/**
 * The current run's log file (add-local-web-log-file design D5): its last lines, laid out like
 * the About page, with Refresh, Download and Show in file browser. Download fetches the file
 * first, so an error answer is shown as a message and never saved as the log file.
 */
export default function LogView() {
  const { t, i18n } = useTranslation();
  const { data, error, isPending, isFetching, dataUpdatedAt, refetch } =
    $api.useQuery("get", "/api/log");
  const [message, setMessage] = useState<Message | null>(null);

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

  const failure = (error: unknown, otherwise: string): Message =>
    isUnauthorized(error)
      ? { text: t("session.missing"), severity: "warning" }
      : { text: otherwise, severity: "error" };

  const download = async () => {
    setMessage(null);
    try {
      const { data: file } = await fetchClient.GET("/api/log/file", {
        parseAs: "blob",
      });
      // an error answer throws in the client, so a file is always there here
      if (file) {
        save(file, data.fileName);
      }
    } catch (error) {
      setMessage(
        failure(
          error,
          error instanceof ApiError && error.status === 404
            ? t("log.notFound")
            : t("log.downloadError"),
        ),
      );
    }
  };

  const reveal = async () => {
    setMessage(null);
    try {
      await fetchClient.POST("/api/files/reveal", {
        body: { path: data.path },
      });
    } catch (error) {
      setMessage(failure(error, t("fileChooser.error.revealFailed")));
    }
  };

  const readAt = new Date(dataUpdatedAt).toLocaleTimeString(
    i18n.resolvedLanguage,
    { hour: "2-digit", minute: "2-digit", second: "2-digit" },
  );

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        {t("log.title")}
      </Typography>
      <Typography sx={{ overflowWrap: "anywhere" }}>{data.fileName}</Typography>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
        <Button
          variant="outlined"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          {t("log.refresh")}
        </Button>
        <Button variant="outlined" onClick={() => void download()}>
          {t("log.download")}
        </Button>
        <Button variant="outlined" onClick={() => void reveal()}>
          {t("fileChooser.reveal")}
        </Button>
      </Stack>
      {message && <Alert severity={message.severity}>{message.text}</Alert>}
      <Typography variant="body2" color="text.secondary">
        {t("log.readAt", { time: readAt })}
      </Typography>
      {data.truncated && (
        <Typography variant="body2" color="text.secondary">
          {t("log.lastLines", { count: data.lines.length })}
        </Typography>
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
