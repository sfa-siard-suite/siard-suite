import { type ReactNode, useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import { useTranslation } from "react-i18next";
import type { DraftControls } from "@siard-web/shared";
import { type Guard, useLeaveGuard } from "../leave/LeaveGuard";

/**
 * The inspect page's bottom button row (edit-archive-metadata design D13): Close on the left, the draft's
 * actions on the right. With unsaved changes, Close and the app's links ask in the leave dialog first (D8),
 * and the browser warns before the tab is closed (D12). After a lost archive or session nothing can be saved,
 * so neither asks.
 */
export default function InspectActions({
  actions,
  controls,
  onClose,
}: {
  actions: ReactNode;
  controls: DraftControls;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // where to go once the user may leave; set while the leave dialog is open
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const dirty = controls.changedCount > 0 && controls.lost === null;
  const guard = useMemo<Guard | null>(
    () => (dirty ? (proceed) => setLeaving(() => proceed) : null),
    [dirty],
  );
  useLeaveGuard(guard);

  useEffect(() => {
    if (!dirty) {
      return undefined;
    }
    const warn = (event: BeforeUnloadEvent) => {
      // the standard way: Chrome and Edge from 119, Firefox and Safari ask on it
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /** Closes the leave dialog, runs Save or Save as with their dialogs and leaves only once saved. */
  const saveAndLeave = async (save: () => Promise<boolean>) => {
    const proceed = leaving;
    setLeaving(null);
    if ((await save()) && proceed) {
      proceed();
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
        onClick={() => (guard ? guard(onClose) : onClose())}
        sx={{ minWidth: 148, minHeight: 42 }}
      >
        {t("inspect.close")}
      </Button>
      {actions}
      <Dialog
        open={leaving !== null}
        onClose={() => setLeaving(null)}
        aria-labelledby="leave-title"
      >
        <DialogTitle id="leave-title">{t("inspect.leave.title")}</DialogTitle>
        <DialogContent>
          <DialogContentText>{t("inspect.leave.text")}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" onClick={() => setLeaving(null)}>
            {t("inspect.leave.stay")}
          </Button>
          <Button
            variant="outlined"
            onClick={() => {
              const proceed = leaving;
              setLeaving(null);
              controls.discard();
              proceed?.();
            }}
          >
            {t("archive.edit.discard")}
          </Button>
          {saveAs && (
            <Button
              variant="outlined"
              onClick={() => void saveAndLeave(saveAs)}
            >
              {t("archive.edit.saveAs")}
            </Button>
          )}
          <Button
            variant="contained"
            onClick={() => void saveAndLeave(controls.save)}
          >
            {t("archive.edit.save")}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
