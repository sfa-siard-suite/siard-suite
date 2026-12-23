import { useMemo, useState } from "react";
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
import { ReasonedButton } from "@siard-web/shared";
import { Outlet, useLocation, useNavigate } from "react-router";
import {
  archiveSteps,
  FORM_MAX_WIDTH,
  resolveArchiveStep,
} from "./archiveSteps";
import { MetadataDraftContext, type OwnedDraft } from "./MetadataDraftContext";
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
  // the preview's archive browser uses the whole width; the forms stay narrow
  const wide = archiveSteps[activeStep]?.path === "/archive/preview";
  const [action, registerPrimaryAction] = useState<PrimaryAction | null>(null);
  const [exit, registerExit] = useState<StepExit | null>(null);
  const context = useMemo(() => ({ registerPrimaryAction, registerExit }), []);
  const [owned, setOwned] = useState<OwnedDraft | null>(null);
  const draftContext = useMemo(() => ({ owned, setOwned }), [owned]);
  const [cancelOpen, setCancelOpen] = useState(false);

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
            >
              <StepLabel>{t(step.titleKey)}</StepLabel>
            </Step>
          ))}
        </Stepper>
        <Box
          sx={{
            minWidth: 0,
            width: "100%",
            maxWidth: wide ? "none" : FORM_MAX_WIDTH,
            mx: "auto",
          }}
        >
          <MetadataDraftContext value={draftContext}>
            <Outlet />
          </MetadataDraftContext>
        </Box>
        <Box
          role="group"
          data-testid="wizard-actions"
          sx={{ mt: "auto", pt: 3, display: "flex", flexWrap: "wrap", gap: 1 }}
        >
          <Button
            onClick={() =>
              exit
                ? exit.onBack()
                : navigate(archiveSteps[activeStep - 1]?.path ?? "/")
            }
          >
            {t("archiveWizard.back")}
          </Button>
          <Button onClick={() => setCancelOpen(true)}>
            {t("button.cancel")}
          </Button>
          {action && (
            <Box sx={{ ml: "auto", display: "flex", flexWrap: "wrap", gap: 1 }}>
              {action.secondary && (
                <ReasonedButton
                  reason={action.secondary.disabledReason ?? null}
                  onClick={action.secondary.onClick}
                >
                  {action.secondary.label}
                </ReasonedButton>
              )}
              <ReasonedButton
                variant="contained"
                reason={action.disabledReason ?? null}
                disabled={action.disabled}
                onClick={action.onClick}
              >
                {action.label}
              </ReasonedButton>
            </Box>
          )}
        </Box>
        <Dialog
          open={cancelOpen}
          onClose={() => setCancelOpen(false)}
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
            <Button onClick={() => setCancelOpen(false)}>
              {t("button.stay")}
            </Button>
            <Button
              onClick={() => {
                exit?.onCancel();
                void navigate("/");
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
