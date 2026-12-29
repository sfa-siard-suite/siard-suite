import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router";
import { ArchiveBrowser } from "@siard-web/shared";
import { useWideContent } from "../wideContent";
import { usePrimaryAction, useStepExit } from "../wizard/WizardActionsContext";
import { asConnectionFormState, connectionPath } from "./connectionFormState";
import PreviewMessage from "./PreviewMessage";
import { useDatabasePreview } from "./useDatabasePreview";

/**
 * The preview step at `/archive/preview/:previewId` (design D8): follows the preview's event
 * stream, shows its progress or failure, and once ready the structure of its archive. Back and a
 * confirmed Cancel close the preview; Back returns to the details form with the values from
 * before, without the password. Next opens the metadata step and keeps the preview open.
 */
export default function DatabasePreviewView() {
  const navigate = useNavigate();
  const { previewId = "" } = useParams();
  const { state } = useLocation();
  // taken once: the archive browser's links replace the location's state
  const [formState] = useState(() => asConnectionFormState(state));
  const { shown, close } = useDatabasePreview(previewId);
  const [sessionLost, setSessionLost] = useState(false);
  const onUnauthorized = useCallback(() => setSessionLost(true), []);

  const back = useCallback(() => {
    close();
    void navigate(formState ? connectionPath(formState) : "/archive", {
      state: formState,
    });
  }, [close, navigate, formState]);
  useStepExit({ onBack: back, onCancel: close });
  const next = useCallback(() => {
    void navigate(`/archive/metadata/${encodeURIComponent(previewId)}`, {
      state: formState,
    });
  }, [navigate, previewId, formState]);

  if (sessionLost) {
    return <PreviewMessage preview={{ state: "session" }} />;
  }
  if (shown.state !== "ready") {
    return <PreviewMessage preview={shown} />;
  }
  return (
    <>
      {shown.archive && <NextAction onClick={next} />}
      <WideArchiveBrowser
        archiveId={shown.archiveId}
        onUnauthorized={onUnauthorized}
      />
    </>
  );
}

/** Next in the action bar while mounted, so only once there is a structure to go on with. */
function NextAction({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  usePrimaryAction({
    label: t("button.next"),
    onClick,
    disabled: false,
  });
  return null;
}

/** Only the browser itself widens the page; its messages keep the form width. */
function WideArchiveBrowser(props: {
  archiveId: string;
  onUnauthorized: () => void;
}) {
  useWideContent();
  return <ArchiveBrowser {...props} structureOnly />;
}
