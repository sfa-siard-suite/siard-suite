import { useState } from "react";
import DeleteIcon from "@mui/icons-material/Delete";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Typography from "@mui/material/Typography";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { $api, ApiError, fetchClient, isUnauthorized } from "../api/client";
import { useFileChooser } from "../files/useFileChooser";
import LoadErrorAlert from "./LoadErrorAlert";

type Failure = {
  key:
    | "session.missing"
    | "inspect.cannotOpen"
    | "inspect.tooMany"
    | "inspect.openFailed"
    | "open.removeError";
  severity: "warning" | "error";
};

const SESSION_MISSING: Failure = {
  key: "session.missing",
  severity: "warning",
};

/** Why the file could not be opened (spec "Archive cannot be opened or is gone"). */
function openFailure(error: unknown): Failure {
  if (isUnauthorized(error)) {
    return SESSION_MISSING;
  }
  const status = error instanceof ApiError ? error.status : undefined;
  return {
    key:
      status === 422
        ? "inspect.cannotOpen"
        : status === 429
          ? "inspect.tooMany"
          : "inspect.openFailed",
    severity: "error",
  };
}

function removeFailure(error: unknown): Failure {
  return isUnauthorized(error)
    ? SESSION_MISSING
    : { key: "open.removeError", severity: "error" };
}

/**
 * Open page: the file chooser above the recently opened archives (add-recent-files design D6). With `purpose="export"`
 * it is the start page's Export step: the opened archive's page starts with the export dialog open
 * (add-html-table-export design D11).
 */
export default function OpenView({
  purpose = "open",
}: {
  purpose?: "open" | "export";
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const recent = $api.useQuery("get", "/api/recent-files");
  const removeEntry = $api.useMutation("delete", "/api/recent-files/{id}");
  const { choose, chooser } = useFileChooser();
  const [failure, setFailure] = useState<Failure | null>(null);
  // a second click while a POST runs would open the archive twice
  const [opening, setOpening] = useState(false);
  const formatTime = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "short",
    timeStyle: "short",
  });

  // the path goes only into the POST body, the route carries the archive id
  const openArchiveAt = async (path: string) => {
    setFailure(null);
    setOpening(true);
    try {
      const { data } = await fetchClient.POST("/api/archive-files", {
        body: { path },
      });
      if (data) {
        void navigate(`/archives/${encodeURIComponent(data.archiveId)}`, {
          state: purpose === "export" ? { export: true } : undefined,
        });
      }
    } catch (error) {
      setFailure(openFailure(error));
    } finally {
      setOpening(false);
    }
  };

  const chooseFile = async () => {
    setFailure(null);
    const path = await choose({ mode: "open", extensions: [".siard"] });
    if (path !== null) {
      await openArchiveAt(path);
    }
  };

  const remove = (id: number) => {
    setFailure(null);
    removeEntry.mutate(
      { params: { path: { id: String(id) } } },
      {
        onSuccess: () =>
          queryClient.invalidateQueries({
            queryKey: ["get", "/api/recent-files"],
          }),
        onError: (error) => setFailure(removeFailure(error)),
      },
    );
  };

  // read before the isPending check, which narrows the query result
  const loadError = recent.error;

  return (
    <Box
      component="section"
      sx={{ display: "flex", flexDirection: "column", flex: 1, gap: 3 }}
    >
      <Typography component="h1" variant="h5">
        {t(purpose === "export" ? "export.title" : "open.title")}
      </Typography>
      {failure && <Alert severity={failure.severity}>{t(failure.key)}</Alert>}
      {chooser}
      <Box>
        <Button
          type="button"
          variant="contained"
          disabled={opening}
          onClick={() => void chooseFile()}
        >
          {t("open.chooseFile")}
        </Button>
      </Box>

      <Box component="section" sx={{ display: "grid", gap: 1 }}>
        <Typography component="h2" variant="h6">
          {t("open.recent")}
        </Typography>
        {recent.isPending ? (
          <LinearProgress />
        ) : loadError ? (
          <LoadErrorAlert error={loadError} messageKey="open.loadError" />
        ) : recent.data?.length === 0 ? (
          <Typography>{t("open.empty")}</Typography>
        ) : (
          <List disablePadding aria-label={t("open.recent")}>
            {recent.data?.map((file) => (
              <ListItem
                key={file.id}
                disablePadding
                secondaryAction={
                  <IconButton
                    edge="end"
                    aria-label={t("open.remove", { name: file.fileName })}
                    // a second click while the DELETE runs would get a 404
                    disabled={removeEntry.isPending}
                    onClick={() => remove(file.id)}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                }
              >
                <ListItemButton
                  disabled={opening}
                  onClick={() => void openArchiveAt(file.path)}
                >
                  <ListItemText
                    primary={file.fileName}
                    secondary={[
                      file.folder,
                      formatTime.format(new Date(file.openedAt)),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    // long folders wrap instead of widening narrow viewports
                    sx={{ overflowWrap: "anywhere" }}
                  />
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        )}
      </Box>
      {/* footer like the archive wizard's */}
      <Box
        role="group"
        sx={{ mt: "auto", pt: 3, display: "flex", flexWrap: "wrap", gap: 1 }}
      >
        <Button onClick={() => void navigate("/")}>{t("open.home")}</Button>
      </Box>
    </Box>
  );
}
