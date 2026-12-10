/**
 * What the details form carries to the preview and back (design D8): the entered values without
 * the password, the name and, once saved, the profile's id.
 */
export interface ConnectionFormState {
  dbmsId: string;
  connectionId?: number;
  values: Record<string, string>;
  name: string;
}

/** The details page the preview's Back returns to: the saved profile, else the new form. */
export function connectionPath(state: ConnectionFormState): string {
  return state.connectionId !== undefined
    ? `/archive/connection?connection=${state.connectionId}`
    : `/archive/connection?dbms=${encodeURIComponent(state.dbmsId)}`;
}

/** The router state if it is a form state, else undefined. */
export function asConnectionFormState(
  state: unknown,
): ConnectionFormState | undefined {
  return typeof state === "object" &&
    state !== null &&
    "dbmsId" in state &&
    "values" in state
    ? (state as ConnectionFormState)
    : undefined;
}
