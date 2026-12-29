import { useCallback, useEffect } from "react";
import { $api, ApiError, isUnauthorized } from "../api/client";
import { useCurrentArchiveRun } from "../api/events";
import type { components } from "../api/schema";

export type ArchiveRun = components["schemas"]["ArchiveRun"];

/**
 * A run for its page (add-archive-run design D2): its request and result from the agent, and while it is running its
 * progress from the window's event stream. Once the stream reports the end, the result is requested.
 *
 * `run` is absent while it is loading; `error` says why it cannot be shown.
 */
export function useArchiveRun(runId: string): {
  run: ArchiveRun | undefined;
  error: unknown;
  reload: () => void;
} {
  const { data, error, refetch } = $api.useQuery(
    "get",
    "/api/archive-runs/{runId}",
    { params: { path: { runId } } },
  );
  const current = useCurrentArchiveRun();
  const live = current?.runId === runId ? current.state : null;
  const running = data?.state.state === "running";
  const endedMeanwhile = running && live !== null && live.state !== "running";
  useEffect(() => {
    if (endedMeanwhile) {
      void refetch();
    }
  }, [endedMeanwhile, refetch]);

  const reload = useCallback(() => void refetch(), [refetch]);
  // a failed reload, e.g. when the window regains focus, does not hide a run that is still known
  if (error && (!data || endedMeanwhile || isLost(error))) {
    return { run: undefined, error, reload };
  }
  if (!data || endedMeanwhile) {
    return { run: undefined, error: null, reload };
  }
  return {
    run: running && live ? { ...data, state: live } : data,
    error: null,
    reload,
  };
}

/** The session is missing, or the run is unknown. */
function isLost(error: unknown) {
  return isUnauthorized(error) || isUnknownRun(error);
}

export function isUnknownRun(error: unknown) {
  return error instanceof ApiError && error.status === 404;
}
