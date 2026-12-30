import { useCallback } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import type { RunningArchiveRun } from "../api/events";
import { useStepExit } from "./WizardActionsContext";

/** Says that a run is running, so no other database can be archived now (add-archive-run design D8). */
export default function RunningRunMessage({ run }: { run: RunningArchiveRun }) {
  const { t } = useTranslation();
  const { runId, dbName, percent } = run;
  return (
    <Alert
      severity="info"
      sx={{ mb: 3, "& .MuiAlert-message": { flexGrow: 1, minWidth: 0 } }}
    >
      <Box sx={{ display: "grid", gap: 1.5, overflowWrap: "anywhere" }}>
        {percent === null
          ? t("archiveRun.wait", { name: dbName })
          : t("archiveRun.waitPercent", { name: dbName, percent })}
        <Button
          component={Link}
          to={`/archive/run/${encodeURIComponent(runId)}`}
          variant="outlined"
          sx={{ justifySelf: "end" }}
        >
          {t("archiveRun.showProgress")}
        </Button>
      </Box>
    </Alert>
  );
}

/** The message in place of a step: nothing to cancel, and Back leads to the start page, as the steps are blocked too. */
export function BlockedStep({ run }: { run: RunningArchiveRun }) {
  const navigate = useNavigate();
  const home = useCallback(() => void navigate("/"), [navigate]);
  useStepExit({ onBack: home, onCancel: null });
  return <RunningRunMessage run={run} />;
}
