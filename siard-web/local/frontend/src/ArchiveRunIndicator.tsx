import { useState } from "react";
import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import CloseIcon from "@mui/icons-material/Close";
import ErrorOutlined from "@mui/icons-material/ErrorOutlined";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { visuallyHidden } from "@mui/utils";
import { useTranslation } from "react-i18next";
import { Link, useMatch } from "react-router";
import { fetchClient } from "./api/client";
import { type ArchiveRunSummary, useCurrentArchiveRun } from "./api/events";

/**
 * The header's chip for the current archive run, on every page but the run's own (add-archive-run design D10): its
 * progress, then its result until that was seen or dismissed in any window. It leads to the run's page.
 */
export default function ArchiveRunIndicator() {
  const { t } = useTranslation();
  const run = useCurrentArchiveRun();
  const onItsPage =
    useMatch("/archive/run/:runId")?.params.runId === run?.runId;
  const text = useRunText(run);
  if (!run || text === null) {
    return null;
  }
  const { state } = run;
  const running = state.state === "running";
  if (onItsPage || (!running && run.seen)) {
    return null;
  }
  // a metadata run has no percentage
  const percent =
    state.state === "running" && run.kind === "full" ? state.percent : null;
  const fullText = percent === null ? text : `${text} ${percent} %`;

  const dismiss = () => {
    fetchClient
      .PUT("/api/archive-runs/{runId}/seen", {
        params: { path: { runId: run.runId } },
      })
      // the event removes the chip in every window; without it, it stays and can be dismissed again
      .catch(() => undefined);
  };

  return (
    <Box
      data-testid="archive-run-indicator"
      sx={{
        display: "flex",
        alignItems: "center",
        height: 32,
        border: 1,
        borderColor: "currentColor",
        borderRadius: 4,
        mr: { xs: 0.5, sm: 1 },
      }}
    >
      {/* the tooltip is also the accessible name */}
      <Tooltip
        title={t("archiveRun.indicator.label", {
          text: fullText,
          name: run.dbName,
        })}
      >
        <ButtonBase
          component={Link}
          to={`/archive/run/${encodeURIComponent(run.runId)}`}
          sx={{
            height: "100%",
            gap: 0.75,
            px: 1.25,
            borderRadius: 4,
            typography: "body2",
            whiteSpace: "nowrap",
            "&:focus-visible": { outline: "2px solid", outlineOffset: 2 },
          }}
        >
          {running ? (
            <CircularProgress
              aria-hidden
              color="inherit"
              size={16}
              thickness={5}
              variant={percent === null ? "indeterminate" : "determinate"}
              value={percent ?? undefined}
              enableTrackSlot
            />
          ) : state.state === "done" ? (
            <CheckCircleOutlined fontSize="small" />
          ) : (
            <ErrorOutlined fontSize="small" />
          )}
          {/* icon and percentage only in narrow windows, so the toolbar fits at 360 px */}
          <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
            {text}
          </Box>
          {percent !== null && <span>{percent} %</span>}
        </ButtonBase>
      </Tooltip>
      {!running && (
        <IconButton
          color="inherit"
          size="small"
          aria-label={t("archiveRun.indicator.dismiss")}
          onClick={dismiss}
        >
          <CloseIcon fontSize="inherit" />
        </IconButton>
      )}
    </Box>
  );
}

/** Tells screen readers once that a run this window saw running has ended; its percentages are not announced. */
export function ArchiveRunAnnouncement() {
  const { t } = useTranslation();
  const run = useCurrentArchiveRun();
  const [followed, setFollowed] = useState<string | null>(null);
  if (run?.state.state === "running" && followed !== run.runId) {
    setFollowed(run.runId);
  }
  const text = useRunText(run);
  const ended =
    run !== null && run.runId === followed && run.state.state !== "running";
  return (
    // always there: a status is only read when its text changes. It stays until the next run, as removing it at once
    // could keep it from being read
    <Box role="status" sx={visuallyHidden}>
      {ended && text !== null
        ? t("archiveRun.indicator.label", { text, name: run.dbName })
        : ""}
    </Box>
  );
}

/** What the run does or how it ended, without its percentage; null if it was cancelled or there is none. */
function useRunText(run: ArchiveRunSummary | null) {
  const { t } = useTranslation();
  const full = run?.kind === "full";
  switch (run?.state.state) {
    case "running":
      return t(
        full ? "archiveRun.indicator.running" : "archiveRun.savingMetadata",
      );
    case "done":
      return t(full ? "archiveRun.indicator.done" : "archiveRun.metadataSaved");
    case "failed":
      return t(
        full ? "archiveRun.failed" : "archiveRun.indicator.savingFailed",
      );
    default:
      return null;
  }
}
