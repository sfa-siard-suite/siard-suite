import { useEffect, useEffectEvent } from "react";
import { fetchClient, isUnauthorized } from "./client";

/** Why a stream gave no more states: the session is missing, or the job is unknown or closed. */
export type StreamLost = "session" | "gone";

/**
 * Follows a job's event stream of `state` events while mounted and `url` is set (design D11 of
 * add-html-table-export). Each state is handed to `onState`; after a final one the stream is
 * closed. A refused stream is reported to `onLost`. The callbacks may change between renders
 * without reopening the stream.
 */
export function useStateStream<S>(
  url: string | null,
  isFinal: (state: S) => boolean,
  onState: (state: S) => void,
  onLost: (reason: StreamLost) => void,
): void {
  const handleState = useEffectEvent((state: S) => {
    onState(state);
    return isFinal(state);
  });
  const handleLost = useEffectEvent(onLost);

  useEffect(() => {
    if (url === null) {
      return;
    }
    const source = new EventSource(url);
    let ended = false;
    source.addEventListener("state", (message: MessageEvent<string>) => {
      const next = JSON.parse(message.data) as S;
      if (handleState(next)) {
        // the agent ends the stream; closing stops the browser from reconnecting
        ended = true;
        source.close();
      }
    });
    source.onerror = () => {
      // a refused stream (401, 404) is closed; a dropped one reconnects by itself
      if (ended || source.readyState !== EventSource.CLOSED) {
        return;
      }
      // EventSource hides the status: ask a cheap endpoint whether the session is gone
      fetchClient.GET("/api/system/info").then(
        () => handleLost("gone"),
        (error: unknown) =>
          handleLost(isUnauthorized(error) ? "session" : "gone"),
      );
    };
    return () => {
      ended = true;
      source.close();
    };
  }, [url]);
}
