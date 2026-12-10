import { createContext, useContext, useEffect, useLayoutEffect } from "react";

export type PrimaryAction = {
  label: string;
  onClick: () => void;
  disabled: boolean;
};

/** A step's own Back, and what it does before a confirmed Cancel leaves the wizard. */
export type StepExit = {
  onBack: () => void;
  onCancel: () => void;
};

export const WizardActionsContext = createContext<{
  registerPrimaryAction: (action: PrimaryAction | null) => void;
  registerExit: (exit: StepExit | null) => void;
} | null>(null);

function useWizardActions() {
  const context = useContext(WizardActionsContext);
  if (!context) {
    throw new Error("wizard actions require a wizard layout");
  }
  return context;
}

export function usePrimaryAction({ label, onClick, disabled }: PrimaryAction) {
  const { registerPrimaryAction } = useWizardActions();
  useEffect(() => {
    registerPrimaryAction({ label, onClick, disabled });
    return () => registerPrimaryAction(null);
  }, [registerPrimaryAction, label, onClick, disabled]);
}

/** Replaces the default Back (previous step) and runs `onCancel` before a confirmed Cancel. */
export function useStepExit({ onBack, onCancel }: StepExit) {
  const { registerExit } = useWizardActions();
  // registered before the step is painted, so an early Back click never takes the default route
  useLayoutEffect(() => {
    registerExit({ onBack, onCancel });
    return () => registerExit(null);
  }, [registerExit, onBack, onCancel]);
}
