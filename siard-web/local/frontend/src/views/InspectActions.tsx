import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useEffectEvent,
  useState,
} from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import { useTranslation } from "react-i18next";
import { type BlockerFunction, useBlocker } from "react-router";
import {
  type DraftControls,
  ReasonedButton,
  type SaveOptions,
} from "@siard-web/shared";

/** Whether `pathname` shows the archive `archiveId`: its own address or one below it. */
export function inArchive(pathname: string, archiveId: string) {
  const base = `/archives/${encodeURIComponent(archiveId)}`;
  return pathname === base || pathname.startsWith(`${base}/`);
}

/**
 * The inspect page's bottom button row (edit-archive-metadata design D13): Close on the left, the draft's
 * actions on the right. With unsaved changes, every navigation inside the app that leaves the archive asks in
 * the leave dialog first: Close, the app's links and the browser's back and forward (edit-metadata-page-navigation
 * design D2, D3). The browser warns before the tab is closed (edit-archive-metadata D12). After a lost archive or
 * session nothing can be saved, so neither asks. While an export starts or runs, both ask too: it goes on after
 * the page is left, but can no longer be followed or cancelled.
 */
export default function InspectActions({
  actions,
  controls,
  current,
  onClose,
  onExport,
  exportBusy,
}: {
  actions: ReactNode;
  controls: DraftControls;
  /** The shown archive's id; Save as changes it before showing the new archive (design D3). */
  current: RefObject<string>;
  onClose: () => void;
  /** Opens the export dialog; not while there are unsaved changes (add-html-table-export design D11). */
  onExport: () => void;
  /** Whether an export of the archive is starting or running. */
  exportBusy: boolean;
}) {
  const { t } = useTranslation();
  // while a save started here runs, its own dialogs replace the leave dialog
  const [saving, setSaving] = useState(false);
  const dirty = controls.changedCount > 0 && controls.lost === null;
  const asks = dirty || exportBusy;
  const leaves = useCallback<BlockerFunction>(
    ({ nextLocation }) =>
      asks && !inArchive(nextLocation.pathname, current.current),
    [asks, current],
  );
  const blocker = useBlocker(leaves);

  // the export ended while its leave dialog was open: stay, so its result is seen
  const stay = useEffectEvent(() => blocker.reset?.());
  useEffect(() => {
    if (!exportBusy) {
      stay();
    }
  }, [exportBusy]);

  useEffect(() => {
    if (!asks) {
      return undefined;
    }
    const warn = (event: BeforeUnloadEvent) => {
      // the standard way: Chrome and Edge from 119, Firefox and Safari ask on it
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [asks]);

  /**
   * Runs Save or Save as with their dialogs and continues to where the user was going once saved; otherwise stays.
   * A Save as does not show the new archive, as the page is left (design D5).
   */
  const saveAndLeave = async (
    save: (options: SaveOptions) => Promise<boolean>,
  ) => {
    const { proceed, reset } = blocker;
    setSaving(true);
    const saved = await save({ openNewArchive: false });
    setSaving(false);
    if (saved) {
      proceed?.();
    } else {
      reset?.();
    }
  };

  const saveAs = controls.saveAs;

  return (
    <Box
      role="group"
      sx={(theme) => ({
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 2.5,
        px: { xs: 3, sm: 6.25 },
        py: "25px",
        borderTop: `2px solid ${theme.palette.border.pane}`,
      })}
    >
      <Button
        variant="outlined"
        onClick={onClose}
        sx={{ minWidth: 148, minHeight: 42 }}
      >
        {t("inspect.close")}
      </Button>
      <ReasonedButton
        reason={controls.changedCount > 0 ? t("export.unsavedChanges") : null}
        onClick={onExport}
        sx={{ minWidth: 148, minHeight: 42 }}
      >
        {t("export.button")}
      </ReasonedButton>
      {actions}
      <Dialog
        open={
          blocker.state === "blocked" && !saving && controls.changedCount > 0
        }
        onClose={() => blocker.reset?.()}
        aria-labelledby="leave-title"
      >
        <DialogTitle id="leave-title">{t("inspect.leave.title")}</DialogTitle>
        <DialogContent>
          <DialogContentText>{t("inspect.leave.text")}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" onClick={() => blocker.reset?.()}>
            {t("inspect.leave.stay")}
          </Button>
          <Button
            variant="outlined"
            onClick={() => {
              controls.discard();
              blocker.proceed?.();
            }}
          >
            {t("archive.edit.discard")}
          </Button>
          {saveAs && (
            <ReasonedButton
              reason={controls.saveAsDisabledReason}
              onClick={() => void saveAndLeave(saveAs)}
            >
              {t("archive.edit.saveAs")}
            </ReasonedButton>
          )}
          <ReasonedButton
            reason={controls.saveDisabledReason}
            onClick={() => void saveAndLeave(controls.save)}
            variant="contained"
          >
            {t("archive.edit.save")}
          </ReasonedButton>
        </DialogActions>
      </Dialog>
      {/* Export is disabled with unsaved changes, so only one of the two dialogs can be open */}
      <Dialog
        open={blocker.state === "blocked" && exportBusy}
        onClose={() => blocker.reset?.()}
        aria-labelledby="leave-export-title"
      >
        <DialogTitle id="leave-export-title">
          {t("export.leave.title")}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>{t("export.leave.text")}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" onClick={() => blocker.proceed?.()}>
            {t("export.leave.leave")}
          </Button>
          <Button variant="contained" onClick={() => blocker.reset?.()}>
            {t("inspect.leave.stay")}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
