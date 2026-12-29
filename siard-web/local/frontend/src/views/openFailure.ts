import { ApiError } from "../api/client";

export type OpenFailureKey =
  "inspect.cannotOpen" | "inspect.tooMany" | "inspect.openFailed";

/** Why a file could not be opened (spec "Archive cannot be opened or is gone"); not for a missing session. */
export function openFailureKey(error: unknown): OpenFailureKey {
  const status = error instanceof ApiError ? error.status : undefined;
  return status === 422
    ? "inspect.cannotOpen"
    : status === 429
      ? "inspect.tooMany" //max number of archives is open already, cannot open
      : "inspect.openFailed";
}
