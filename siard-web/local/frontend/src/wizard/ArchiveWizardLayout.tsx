import { useCallback, useContext, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Step from "@mui/material/Step";
import StepLabel from "@mui/material/StepLabel";
import Stepper from "@mui/material/Stepper";
import { useTranslation } from "react-i18next";
import { ACTION_BUTTON_SIZE, ReasonedButton } from "@siard-web/shared";
import { Outlet, useLocation, useNavigate } from "react-router";
import { useRunningArchiveRun } from "../api/events";
import { WideContentContext } from "../wideContent";
import {
  archiveSteps,
  FORM_MAX_WIDTH,
  resolveArchiveStep,
} from "./archiveSteps";
import { MetadataDraftContext, type OwnedDraft } from "./MetadataDraftContext";
import RunningRunMessage, { BlockedStep } from "./RunningRunMessage";
import {
  WizardActionsContext,
  type PrimaryAction,
  type StepExit,
} from "./WizardActionsContext";

export default function ArchiveWizardLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const activeStep = resolveArchiveStep(pathname);
  // while the preview's archive browser is shown, it and the buttons are one card as wide as the
  // window, as on the archive page; messages and forms stay narrow
  const setPageWide = useContext(WideContentContext);
  const [card, setCard] = useState(false);
  const setWide = useCallback(
    (wide: boolean) => {
      setCard(wide);
      setPageWide(wide);
    },
    [setPageWide],
  );
  const [action, registerPrimaryAction] = useState<PrimaryAction | null>(null);
  const [exit, registerExit] = useState<StepExit | null>(null);
  const context = useMemo(() => ({ registerPrimaryAction, registerExit }), []);
  const [owned, setOwned] = useState<OwnedDraft | null>(null);
  const draftContext = useMemo(() => ({ owned, setOwned }), [owned]);
  // while a run is running, its message takes the place of every step but the run's page; the connection details stay
  // below it, so that nothing typed is lost (add-archive-run design D8)
  const running = useRunningArchiveRun();
  const step = archiveSteps[activeStep]?.path;
  const waitingRun = step === "/archive/run" ? null : running;
  const blocked = waitingRun !== null && step !== "/archive/connection";
  const cancellable =
    exit === null || (exit.onCancel !== null && !exit.cancelDisabled);
  // the page Cancel was activated on: the dialog does not follow to another step, and closes when there is nothing
  // left to cancel
  const [cancelledPath, setCancelledPath] = useState<string | null>(null);
  const cancelOpen = cancelledPath === pathname && cancellable; // open if cancel was clicked on current path & there is smth to cancel
  const closeCancel = () => setCancelledPath(null);

  return (
    <WizardActionsContext value={context}>
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          minWidth: 0,
          gap: 3,
        }}
      >
        <Stepper
          alternativeLabel
          activeStep={activeStep}
          data-testid="archive-stepper"
        >
          {archiveSteps.map((step, index) => (
            <Step
              key={step.path}
              aria-current={index === activeStep ? "step" : undefined}
              sx={{ minWidth: 0, px: { xs: 0.25, sm: 1 } }}
            >
              <StepLabel
                // five titles do not fit next to each other on a narrow window: long words break
                sx={{
                  "& .MuiStepLabel-label": {
                    fontSize: { xs: 11, sm: 14 },
                    // whole pixels, so the content below is not moved by a fraction
                    lineHeight: { xs: "16px", sm: 1.43 },
                    hyphens: "auto",
                    overflowWrap: "anywhere",
                  },
                }}
              >
                {t(step.titleKey)}
              </StepLabel>
            </Step>
          ))}
        </Stepper>
        <Box
          data-testid="wizard-step"
          sx={{
            display: "flex",
            flexDirection: "column",
            flexGrow: 1,
            width: "100%",
            maxWidth: card ? "none" : FORM_MAX_WIDTH,
            mx: "auto",
            // height 0 + grow: the browser fits the window and scrolls inside, so the buttons stay in view
            ...(card && {
              height: 0,
              minHeight: 500,
              bgcolor: "background.paper",
            }),
          }}
        >
          <Box
            sx={
              card
                ? {
                    display: "flex",
                    flexDirection: "column",
                    flexGrow: 1,
                    minHeight: 0,
                  }
                : undefined
            }
          >
            <WideContentContext value={setWide}>
              <MetadataDraftContext value={draftContext}>
                {waitingRun && !blocked && (
                  <RunningRunMessage run={waitingRun} />
                )}
                {blocked ? <BlockedStep run={waitingRun} /> : <Outlet />}
              </MetadataDraftContext>
            </WideContentContext>
          </Box>
          <Box
            role="group"
            data-testid="wizard-actions"
            sx={(theme) => ({
              display: "flex",
              flexWrap: "wrap",
              gap: { xs: 1, sm: 2.5 },
              ...(card
                ? {
                    px: { xs: 3, sm: 6.25 },
                    py: "25px",
                    borderTop: `2px solid ${theme.palette.border.pane}`,
                  }
                : { mt: "auto", pt: 3 }),
            })}
          >
            {exit?.onBack !== null && (
              <Button
                variant="outlined"
                sx={ACTION_BUTTON_SIZE}
                onClick={
                  exit?.onBack ??
                  (() => navigate(archiveSteps[activeStep - 1]?.path ?? "/"))
                }
              >
                {t("archiveWizard.back")}
              </Button>
            )}
            {exit?.onCancel !== null && (
              <Button
                variant="outlined"
                sx={ACTION_BUTTON_SIZE}
                disabled={!cancellable}
                onClick={() => setCancelledPath(pathname)}
              >
                {t("button.cancel")}
              </Button>
            )}
            {action && (
              <Box
                sx={{
                  ml: "auto",
                  display: "flex",
                  flexWrap: "wrap",
                  gap: { xs: 1, sm: 2.5 },
                }}
              >
                {[action.tertiary, action.secondary].map(
                  (further) =>
                    further && (
                      <ReasonedButton
                        key={further.label}
                        sx={ACTION_BUTTON_SIZE}
                        reason={further.disabledReason ?? null}
                        disabled={further.disabled}
                        onClick={further.onClick}
                      >
                        {further.label}
                      </ReasonedButton>
                    ),
                )}
                <ReasonedButton
                  variant="contained"
                  sx={ACTION_BUTTON_SIZE}
                  reason={action.disabledReason ?? null}
                  disabled={action.disabled}
                  onClick={action.onClick}
                >
                  {action.label}
                </ReasonedButton>
              </Box>
            )}
          </Box>
        </Box>
        <Dialog
          open={cancelOpen}
          onClose={closeCancel}
          aria-labelledby="archive-cancel-title"
          aria-describedby="archive-cancel-text"
        >
          <DialogTitle id="archive-cancel-title">
            {t("archiveWizard.cancelTitle")}
          </DialogTitle>
          <DialogContent>
            <DialogContentText id="archive-cancel-text">
              {t("archiveWizard.cancelText")}
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={closeCancel}>{t("button.stay")}</Button>
            <Button
              onClick={() => {
                closeCancel();
                exit?.onCancel?.();
                if (!exit?.staysOnCancel) {
                  void navigate("/");
                }
              }}
            >
              {t("archiveWizard.cancelConfirm")}
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </WizardActionsContext>
  );
}
