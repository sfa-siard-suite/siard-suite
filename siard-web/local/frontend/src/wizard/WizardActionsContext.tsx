import { createContext, useContext, useEffect, useLayoutEffect } from "react";

/** What every button of a step in the action bar has. */
type WizardAction = {
  label: string;
  onClick: () => void;
  /** Why the action cannot be used, shown as its tooltip; absent when it can. */
  disabledReason?: string;
};

export type PrimaryAction = WizardAction & {
  /** Not usable for a moment, without a reason to show, e.g. while a request runs. */
  disabled: boolean;
  /** A further action, shown as an outlined button left of this one. */
  secondary?: WizardAction;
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

export function usePrimaryAction({
  label,
  onClick,
  disabled,
  disabledReason,
  secondary,
}: PrimaryAction) {
  const { registerPrimaryAction } = useWizardActions();
  // compared by its parts, so a step may pass a new object on every render
  const secondaryLabel = secondary?.label;
  const onSecondaryClick = secondary?.onClick;
  const secondaryReason = secondary?.disabledReason;
  useEffect(() => {
    registerPrimaryAction({
      label,
      onClick,
      disabled,
      disabledReason,
      secondary:
        secondaryLabel !== undefined && onSecondaryClick
          ? {
              label: secondaryLabel,
              onClick: onSecondaryClick,
              disabledReason: secondaryReason,
            }
          : undefined,
    });
    return () => registerPrimaryAction(null);
  }, [
    registerPrimaryAction,
    label,
    onClick,
    disabled,
    disabledReason,
    secondaryLabel,
    onSecondaryClick,
    secondaryReason,
  ]);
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
