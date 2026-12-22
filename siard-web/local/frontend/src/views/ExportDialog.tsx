import { useEffect, useLayoutEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import { focusManager, useQueries } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { $api, ApiError, fetchClient, isUnauthorized } from "../api/client";
import type { components } from "../api/schema";
import { useStateStream } from "../api/stateStream";

type ExportState = components["schemas"]["ExportState"];
type ExportTable = components["schemas"]["ExportTable"];

const TARGET_EXISTS = "urn:siard-suite:export-target-exists";
const RUNNING = "urn:siard-suite:export-running";

/** What the dialog shows: the choices (with why the last Start failed), the archive gone, or the export's state. */
type Step =
  | { step: "choose"; error: string | null }
  | { step: "gone" }
  | { step: "export"; exportId: string; state: ExportState };

const key = (table: ExportTable) => `${table.schema}\u0000${table.table}`;

/**
 * Exports tables of an open archive as HTML (add-html-table-export design D11): the user checks tables and chooses a
 * folder, then follows the export's progress. While it runs, only Cancel closes the dialog.
 */
export default function ExportDialog({
  archiveId,
  choose,
  onBusy,
  onClose,
  onSessionLost,
}: {
  archiveId: string;
  /** Asks for a folder with the page's file chooser; null when cancelled. */
  choose: () => Promise<string | null>;
  /** Whether an export is starting or running; the page then asks before it is left. */
  onBusy: (busy: boolean) => void;
  onClose: () => void;
  onSessionLost: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [folder, setFolder] = useState<string | null>(null);
  const [step, setStep] = useState<Step>({ step: "choose", error: null });
  // Start was sent and not answered yet, which takes a while if the archive is busy
  const [starting, setStarting] = useState(false);

  const archive = $api.useQuery("get", "/api/archives/{archiveId}", {
    params: { path: { archiveId } },
  });
  // the same requests as the archive tree's, answered from its cache
  const schemaQueries = useQueries({
    queries: (archive.data?.schemas ?? []).map((schema) =>
      $api.queryOptions("get", "/api/archives/{archiveId}/schemas/{s}", {
        params: { path: { archiveId, s: schema.index ?? 0 } },
      }),
    ),
  });
  const schemas = (archive.data?.schemas ?? []).map((schema, index) => ({
    name: schema.name ?? "",
    tables: (schemaQueries[index]?.data?.tables ?? []).map((table) => ({
      schema: schema.name ?? "",
      table: table.name ?? "",
    })),
  }));
  const chosen = schemas
    .flatMap((schema) => schema.tables)
    .filter((table) => checked.has(key(table)));

  const exportId = step.step === "export" ? step.exportId : null;
  useStateStream<ExportState>(
    exportId &&
      `/api/archive-files/${encodeURIComponent(archiveId)}/exports/${encodeURIComponent(exportId)}/events`,
    (state) => state.state !== "running",
    (state) => {
      if (state.state === "cancelled") {
        onClose();
      } else if (exportId) {
        setStep({ step: "export", exportId, state });
      }
    },
    (reason) =>
      reason === "session" ? onSessionLost() : setStep({ step: "gone" }),
  );

  const toggle = (tables: ExportTable[], on: boolean) =>
    setChecked((before) => {
      const next = new Set(before);
      tables.forEach((table) =>
        on ? next.add(key(table)) : next.delete(key(table)),
      );
      return next;
    });

  const chooseFolder = async () => {
    const path = await choose();
    if (path !== null) {
      setFolder(path);
      setStep({ step: "choose", error: null });
    }
  };

  const start = async () => {
    if (folder === null) {
      return;
    }
    setStarting(true);
    try {
      const { data } = await fetchClient.POST(
        "/api/archive-files/{archiveId}/exports",
        {
          params: { path: { archiveId } },
          body: { format: "html", folder, tables: chosen },
        },
      );
      if (!data) {
        throw new Error("the export answered without an id");
      }
      setStep({
        step: "export",
        exportId: data.exportId,
        state: {
          state: "running",
          percent: 0,
          table: chosen[0]?.table ?? "",
          tablesDone: 0,
          tablesTotal: chosen.length,
        },
      });
    } catch (error) {
      if (isUnauthorized(error)) {
        onSessionLost();
      } else if (error instanceof ApiError && error.status === 404) {
        setStep({ step: "gone" });
      } else {
        setStep({ step: "choose", error: startError(error) });
      }
    } finally {
      setStarting(false);
    }
  };

  function startError(error: unknown) {
    if (error instanceof ApiError && error.problem.type === TARGET_EXISTS) {
      return t("export.targetExists", { path: error.problem.detail ?? "" });
    }
    if (error instanceof ApiError && error.problem.type === RUNNING) {
      return t("export.running");
    }
    return t("export.startFailed");
  }

  const cancel = () => {
    if (exportId === null) {
      return;
    }
    fetchClient
      .DELETE("/api/archive-files/{archiveId}/exports/{exportId}", {
        params: { path: { archiveId, exportId } },
      })
      .catch((error: unknown) => {
        if (isUnauthorized(error)) {
          onSessionLost();
        } else {
          // the export is gone: nothing is left to cancel
          onClose();
        }
      });
  };

  const reveal = (path: string) =>
    fetchClient.POST("/api/files/reveal", { body: { path } }).catch(() => {
      // the folder stays where it is; the user can open it themselves
    });

  const running = step.step === "export" && step.state.state === "running";
  // the export holds the archive's lock: a reload of the page's data when the window regains focus would wait for
  // it and fail with 503, which replaces the page with a load error. Afterwards the focus check is back.
  useEffect(() => {
    if (!running) {
      return;
    }
    focusManager.setFocused(false);
    return () => focusManager.setFocused(undefined);
  }, [running]);
  const busy = starting || running;
  // useLayoutEffect, not useEffect: it runs before the final state is displayed. Otherwise a quick click on a
  // button that leaves the page (OK after the archive is gone) would still be blocked as if the export were running
  useLayoutEffect(() => {
    if (!busy) {
      return;
    }
    onBusy(true);
    return () => onBusy(false);
  }, [busy, onBusy]);

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      // while starting or running, Escape and clicks outside do nothing: only Cancel ends a running export
      onClose={busy ? undefined : onClose}
      aria-labelledby="export-title"
    >
      <DialogTitle id="export-title">{t("export.title")}</DialogTitle>
      {content()}
    </Dialog>
  );

  function content() {
    if (step.step === "gone") {
      return (
        <>
          <DialogContent>
            <Alert severity="warning">{t("archive.notOpen")}</Alert>
          </DialogContent>
          <DialogActions>
            <Button variant="contained" onClick={() => void navigate("/")}>
              {t("export.ok")}
            </Button>
          </DialogActions>
        </>
      );
    }
    if (step.step === "choose") {
      return (
        <>
          <DialogContent>
            <DialogContentText>{t("export.text")}</DialogContentText>
            <Box
              role="group"
              aria-label={t("export.tables")}
              sx={{ my: 1, maxHeight: 320, overflowY: "auto" }}
            >
              {schemas.map((schema) => {
                const count = schema.tables.filter((table) =>
                  checked.has(key(table)),
                ).length;
                return (
                  <Box key={schema.name}>
                    <FormControlLabel
                      label={schema.name}
                      control={
                        <Checkbox
                          checked={count > 0 && count === schema.tables.length}
                          indeterminate={
                            count > 0 && count < schema.tables.length
                          }
                          disabled={schema.tables.length === 0}
                          onChange={(event) =>
                            toggle(schema.tables, event.target.checked)
                          }
                        />
                      }
                    />
                    <Box
                      sx={{ display: "flex", flexDirection: "column", pl: 4 }}
                    >
                      {schema.tables.map((table) => (
                        <FormControlLabel
                          key={table.table}
                          label={table.table}
                          control={
                            <Checkbox
                              checked={checked.has(key(table))}
                              onChange={(event) =>
                                toggle([table], event.target.checked)
                              }
                            />
                          }
                        />
                      ))}
                    </Box>
                  </Box>
                );
              })}
            </Box>
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 2,
              }}
            >
              <Button
                variant="outlined"
                disabled={starting}
                onClick={() => void chooseFolder()}
              >
                {t("export.chooseFolder")}
              </Button>
              <Typography sx={{ overflowWrap: "anywhere" }}>
                {folder ?? t("export.noFolder")}
              </Typography>
            </Box>
            {step.error && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {step.error}
              </Alert>
            )}
          </DialogContent>
          <DialogActions>
            <Button variant="outlined" disabled={starting} onClick={onClose}>
              {t("export.cancel")}
            </Button>
            <Button
              variant="contained"
              disabled={starting || chosen.length === 0 || folder === null}
              onClick={() => void start()}
            >
              {t("export.start")}
            </Button>
          </DialogActions>
        </>
      );
    }
    const { state } = step;
    switch (state.state) {
      case "done":
        return (
          <>
            <DialogContent>
              <DialogContentText>{t("export.done")}</DialogContentText>
              <Typography sx={{ mt: 1, overflowWrap: "anywhere" }}>
                {state.folder}
              </Typography>
            </DialogContent>
            <DialogActions>
              <Button
                variant="outlined"
                onClick={() => void reveal(state.folder)}
              >
                {t("fileChooser.reveal")}
              </Button>
              <Button variant="contained" onClick={onClose}>
                {t("export.close")}
              </Button>
            </DialogActions>
          </>
        );
      case "failed":
        return (
          <>
            <DialogContent>
              <Alert severity="error">
                {t("export.failed")} {state.message}
              </Alert>
            </DialogContent>
            <DialogActions>
              <Button variant="contained" onClick={onClose}>
                {t("export.ok")}
              </Button>
            </DialogActions>
          </>
        );
      case "cancelled":
        // the dialog closes on it
        return null;
      default:
        return (
          <>
            <DialogContent sx={{ display: "grid", gap: 1 }}>
              <Typography>
                {t("export.table", { table: state.table })}
              </Typography>
              <LinearProgress
                variant="determinate"
                value={state.percent}
                aria-label={t("export.progress")}
              />
              <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
                {t("export.tablesDone", {
                  done: state.tablesDone,
                  total: state.tablesTotal,
                })}
              </Typography>
            </DialogContent>
            <DialogActions>
              <Button variant="outlined" onClick={cancel}>
                {t("export.cancel")}
              </Button>
            </DialogActions>
          </>
        );
    }
  }
}
