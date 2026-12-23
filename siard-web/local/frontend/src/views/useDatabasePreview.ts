import { useCallback, useState } from "react";
import { $api, ApiError, fetchClient, isUnauthorized } from "../api/client";
import type { components } from "../api/schema";
import { useStateStream } from "../api/stateStream";

type PreviewState = components["schemas"]["PreviewState"];

/** What a page of the preview shows: the stream's last state, or why there is nothing to show. */
export type ShownPreview =
  | Exclude<PreviewState, { state: "ready" }>
  /** `loaded`: the archive's structure has arrived. */
  | { state: "ready"; archiveId: string; loaded: boolean }
  | { state: "session" }
  | { state: "gone" };

/**
 * Follows a preview for the wizard's preview and metadata steps (add-archive-metadata-step design
 * D1): its event stream, then its archive, which may be closed (404) or refused (401) later.
 */
export function useDatabasePreview(previewId: string): {
  shown: ShownPreview;
  /** Closes the preview, or cancels it while it loads. */
  close: () => void;
} {
  const [streamed, setStreamed] = useState<
    PreviewState | { state: "session" } | { state: "gone" }
  >({ state: "loading", percent: 0 });

  useStateStream<PreviewState>(
    `/api/database-previews/${encodeURIComponent(previewId)}/events`,
    (state) => state.state !== "loading",
    setStreamed,
    (reason) => setStreamed({ state: reason }),
  );

  const archiveId = streamed.state === "ready" ? streamed.archiveId : null;
  // same query key as the archive browser's own archive query, so this sends no extra request
  const archive = $api.useQuery(
    "get",
    "/api/archives/{archiveId}",
    { params: { path: { archiveId: archiveId ?? "" } } },
    { enabled: archiveId !== null },
  );

  const close = useCallback(() => {
    fetchClient
      .DELETE("/api/database-previews/{previewId}", {
        params: { path: { previewId } },
      })
      .catch(() => {
        // already closed or the session is gone: leaving is still what the user asked for
      });
  }, [previewId]);

  return { shown: shownState(), close };

  function shownState(): ShownPreview {
    if (streamed.state !== "ready") {
      return streamed;
    }
    // a thrown ApiError, which the generated error type does not know
    const error: unknown = archive.error;
    if (isUnauthorized(error)) {
      return { state: "session" };
    }
    if (error instanceof ApiError && error.status === 404) {
      return { state: "gone" };
    }
    return {
      state: "ready",
      archiveId: streamed.archiveId,
      loaded: archive.isSuccess,
    };
  }
}
