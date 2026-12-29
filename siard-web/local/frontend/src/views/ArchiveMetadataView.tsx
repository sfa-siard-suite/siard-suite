import { useCallback, useState } from "react";
import LinearProgress from "@mui/material/LinearProgress";
import { useLocation, useNavigate, useParams } from "react-router";
import { useMetadataDraft } from "../wizard/MetadataDraftContext";
import { useStepExit } from "../wizard/WizardActionsContext";
import ArchiveMetadataForm from "./ArchiveMetadataForm";
import { asConnectionFormState, connectionPath } from "./connectionFormState";
import LostMetadataDraft from "./LostMetadataDraft";
import LoadErrorAlert from "./LoadErrorAlert";
import PreviewMessage from "./PreviewMessage";
import { useDatabasePreview } from "./useDatabasePreview";

/**
 * The metadata step at `/archive/metadata/:previewId` (add-archive-metadata-step design D1). It
 * follows the preview like the preview step, so a reload works. Back returns to the preview,
 * which stays open, or to the connection details once the preview is gone; a confirmed Cancel
 * closes it.
 */
export default function ArchiveMetadataView() {
  const navigate = useNavigate();
  const { previewId = "" } = useParams();
  // the connection form's values, handed back for the preview's own Back (design D3)
  const { state } = useLocation();
  const { shown: followed, close } = useDatabasePreview(previewId);
  // set when starting a run shows that the preview was closed or the session is missing: the preview itself is only
  // checked again when the window regains focus
  const [lost, setLost] = useState<"session" | "gone" | null>(null);
  const shown = lost ? { state: lost } : followed;
  const { draft } = useMetadataDraft(previewId);
  const gone = shown.state === "gone" || shown.state === "cancelled";

  const back = useCallback(() => {
    const formState = asConnectionFormState(state);
    const path = !gone
      ? `/archive/preview/${encodeURIComponent(previewId)}`
      : formState
        ? connectionPath(formState)
        : "/archive";
    void navigate(path, { state });
  }, [navigate, previewId, state, gone]);
  useStepExit({ onBack: back, onCancel: close });

  if (gone && Object.keys(draft).length > 0) {
    return <LostMetadataDraft draft={draft} />;
  }
  if (shown.state !== "ready") {
    return <PreviewMessage preview={shown} />;
  }
  if (shown.loadError) {
    return (
      <LoadErrorAlert
        error={shown.loadError}
        messageKey="databasePreview.problem.other"
      />
    );
  }
  if (!shown.archive) {
    return <LinearProgress />;
  }
  return (
    <ArchiveMetadataForm
      previewId={previewId}
      archive={shown.archive}
      onLost={setLost}
    />
  );
}
