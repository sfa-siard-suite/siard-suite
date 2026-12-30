import { useCallback, useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import LinearProgress from "@mui/material/LinearProgress";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router";
import { fetchClient, isUnauthorized } from "../api/client";
import { useDraftOfRun } from "../wizard/MetadataDraftContext";
import { usePrimaryAction, useStepExit } from "../wizard/WizardActionsContext";
import ArchiveRunFailure from "./ArchiveRunFailure";
import ArchiveRunProgress from "./ArchiveRunProgress";
import ArchiveRunResult from "./ArchiveRunResult";
import { isUnknownRun, useArchiveRun } from "./useArchiveRun";

/**
 * The archiving step progress/result page at `/archive/run/:runId` (add-archive-run design D9): a run's progress with Cancel, then its
 * result or failure. A cancelled run leads back to the metadata page.
 */
export default function ArchiveRunView() {
  const navigate = useNavigate();
  const { runId = "" } = useParams();
  // the connection form's values: not used here, only passed on, so that Back on the metadata page can fill in the form
  const { state: formState } = useLocation();
  const { run, error, reload } = useArchiveRun(runId);
  const [sessionLost, setSessionLost] = useState(false);
  const onSessionLost = useCallback(() => setSessionLost(true), []);
  const [cancelRequested, setCancelRequested] = useState(false);

  const restoreDraft = useDraftOfRun(run);
  const previewId = run?.previewId ?? "";
  const metadataPath = `/archive/metadata/${encodeURIComponent(previewId)}`;
  const backToMetadata = useCallback(() => {
    restoreDraft();
    void navigate(metadataPath, { state: formState });
  }, [restoreDraft, navigate, metadataPath, formState]);
  const cancelled = run?.state.state === "cancelled";
  useEffect(() => {
    if (cancelled) {
      restoreDraft();
      // replaced: the page of a cancelled run has nothing to go back to
      void navigate(metadataPath, { state: formState, replace: true });
    }
  }, [cancelled, restoreDraft, navigate, metadataPath, formState]);

  const unseen =
    run !== undefined &&
    !run.seen &&
    (run.state.state === "done" || run.state.state === "failed");
  useEffect(() => {
    if (unseen) {
      fetchClient
        .PUT("/api/archive-runs/{runId}/seen", { params: { path: { runId } } })
        // if it fails, the header keeps showing the result, which can be opened again
        .catch(() => undefined);
    }
  }, [unseen, runId]);

  const cancel = useCallback(() => {
    setCancelRequested(true);
    fetchClient
      .DELETE("/api/archive-runs/{runId}", { params: { path: { runId } } })
      .catch((failure: unknown) => {
        if (isUnauthorized(failure)) {
          setSessionLost(true);
        } else {
          // unknown meanwhile, or the agent did not answer: show how the run stands
          setCancelRequested(false);
          reload();
        }
      });
  }, [runId, reload]);

  if (sessionLost || isUnauthorized(error)) {
    return <NoRun messageKey="session.missing" />;
  }
  if (error) {
    return (
      <NoRun
        messageKey={
          isUnknownRun(error) ? "archiveRun.gone" : "archiveRun.loadError"
        }
      />
    );
  }
  switch (run?.state.state) {
    case "running": {
      const cancelling = cancelRequested || run.state.cancelling;
      return (
        <>
          <RunExit onCancel={cancel} cancelling={cancelling} />
          <ArchiveRunProgress
            dbName={run.dbName}
            kind={run.kind}
            state={{ ...run.state, cancelling }}
          />
        </>
      );
    }
    case "done":
      return (
        <>
          <RunExit />
          <ArchiveRunResult
            run={run}
            records={run.state.records}
            onBackToMetadata={backToMetadata}
            onSessionLost={onSessionLost}
          />
        </>
      );
    case "failed":
      return (
        <>
          <RunExit />
          <ArchiveRunFailure
            failure={run.state}
            onBackToMetadata={backToMetadata}
          />
        </>
      );
    default:
      // loading, or cancelled and about to leave
      return (
        <>
          <RunExit />
          <LinearProgress />
        </>
      );
  }
}

/** The run page has no Back, and Cancel only while the run is running. */
function RunExit({
  onCancel = null,
  cancelling = false,
}: {
  onCancel?: (() => void) | null;
  cancelling?: boolean;
}) {
  useStepExit({
    onBack: null,
    onCancel,
    staysOnCancel: true,
    cancelDisabled: cancelling,
  });
  return null;
}

/** Why there is no run to show, with Home as the only action. */
function NoRun({
  messageKey,
}: {
  messageKey: "session.missing" | "archiveRun.gone" | "archiveRun.loadError";
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const home = useCallback(() => void navigate("/"), [navigate]);
  usePrimaryAction({ label: t("open.home"), onClick: home });
  return (
    <>
      <RunExit />
      <Alert severity="warning">{t(messageKey)}</Alert>
    </>
  );
}
