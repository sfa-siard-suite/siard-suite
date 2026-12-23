import { useCallback } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useStepExit } from "../wizard/WizardActionsContext";
import PreviewMessage from "./PreviewMessage";
import { useDatabasePreview } from "./useDatabasePreview";

/**
 * The metadata step at `/archive/metadata/:previewId` (add-archive-metadata-step design D1). It
 * follows the preview like the preview step, so a reload works. Back returns to the preview,
 * which stays open; a confirmed Cancel closes it.
 */
export default function ArchiveMetadataView() {
  const navigate = useNavigate();
  const { previewId = "" } = useParams();
  // the connection form's values, handed back for the preview's own Back (design D3)
  const { state } = useLocation();
  const { shown, close } = useDatabasePreview(previewId);

  const back = useCallback(() => {
    void navigate(`/archive/preview/${encodeURIComponent(previewId)}`, {
      state,
    });
  }, [navigate, previewId, state]);
  useStepExit({ onBack: back, onCancel: close });

  if (shown.state !== "ready") {
    return <PreviewMessage preview={shown} />;
  }
  // the form follows with task group 2 of the change
  return null;
}
