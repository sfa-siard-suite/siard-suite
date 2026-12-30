import { createContext, useContext, useLayoutEffect, useMemo } from "react";

/** What every button of a step in the action bar has. */
type WizardAction = {
  label: string;
  onClick: () => void;
  /** Not usable for now, without a reason to show, e.g. while a request runs. */
  disabled?: boolean;
  /** Why the action cannot be used, shown as its tooltip; absent when it can. */
  disabledReason?: string;
};

export type PrimaryAction = WizardAction & {
  /** A further action, shown as an outlined button left of this one. */
  secondary?: WizardAction;
  /** One more, left of the secondary one. */
  tertiary?: WizardAction;
};

/** A step's own Back and Cancel. */
export type StepExit = {
  /** Null: the step shows no Back. */
  onBack: (() => void) | null;
  /** Runs once Cancel is confirmed; null: the step shows no Cancel. */
  onCancel: (() => void) | null;
  /** A confirmed Cancel stays on the page instead of leaving the wizard. */
  staysOnCancel?: boolean;
  /** Cancel is shown but cannot be used, e.g. because it was confirmed already. */
  cancelDisabled?: boolean;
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

/** The action, unchanged while its parts are, so a step may pass a new object on every render. */
function useStableAction(action: WizardAction | undefined) {
  const label = action?.label;
  const onClick = action?.onClick;
  const disabled = action?.disabled;
  const disabledReason = action?.disabledReason;
  return useMemo(
    () =>
      label !== undefined && onClick
        ? { label, onClick, disabled, disabledReason }
        : undefined,
    [label, onClick, disabled, disabledReason],
  );
}

export function usePrimaryAction(action: PrimaryAction) {
  const { registerPrimaryAction } = useWizardActions();
  const primary = useStableAction(action);
  const secondary = useStableAction(action.secondary);
  const tertiary = useStableAction(action.tertiary);
  // with the step, not after it, so a button never stays usable for a moment after a click has disabled it
  useLayoutEffect(() => {
    registerPrimaryAction(primary ? { ...primary, secondary, tertiary } : null);
    return () => registerPrimaryAction(null);
  }, [registerPrimaryAction, primary, secondary, tertiary]);
}

/** Replaces the default Back (previous step) and Cancel (leaves the wizard). */
export function useStepExit({
  onBack,
  onCancel,
  staysOnCancel,
  cancelDisabled,
}: StepExit) {
  const { registerExit } = useWizardActions();
  // registered before the step is painted, so an early Back click never takes the default route
  useLayoutEffect(() => {
    registerExit({ onBack, onCancel, staysOnCancel, cancelDisabled });
    return () => registerExit(null);
  }, [registerExit, onBack, onCancel, staysOnCancel, cancelDisabled]);
}
