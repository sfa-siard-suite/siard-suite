export const archiveSteps = [
  { path: "/archive", titleKey: "archiveWizard.selectConnection" },
  { path: "/archive/connection", titleKey: "archiveWizard.connectionDetails" },
  { path: "/archive/preview", titleKey: "archiveWizard.preview" },
  { path: "/archive/metadata", titleKey: "archiveWizard.metadata" },
  { path: "/archive/run", titleKey: "archiveWizard.run" },
] as const;

/** Content width of the form steps, and of the preview step's messages. */
export const FORM_MAX_WIDTH = 960;

export function resolveArchiveStep(pathname: string): number {
  return archiveSteps.reduce<number>((active, step, index) => {
    const matches =
      pathname === step.path || pathname.startsWith(`${step.path}/`);
    return matches &&
      (active === -1 || step.path.length > archiveSteps[active].path.length)
      ? index
      : active;
  }, -1);
}
