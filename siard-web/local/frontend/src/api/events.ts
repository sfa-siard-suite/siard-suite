import { createContext, useContext, useEffect, useState } from "react";
import type { components } from "./schema";

type AgentEvent = components["schemas"]["AgentEvent"];
export type ArchiveRunSummary = components["schemas"]["ArchiveRunSummary"];

/** The agent's current archive run, running or ended; null if there is none (add-archive-run design D2). */
export const CurrentArchiveRunContext = createContext<ArchiveRunSummary | null>(
  null,
);

export function useCurrentArchiveRun() {
  return useContext(CurrentArchiveRunContext);
}

/**
 * Keeps this window's event stream open while mounted (design D5) and returns the archive run it reports. The open
 * stream is the window's presence signal: the agent exits once no window is connected.
 *
 * Call it only once per window (the app shell does), because every call opens its own stream. Components read the run
 * with `useCurrentArchiveRun`.
 */
export function useAgentEvents(): ArchiveRunSummary | null {
  const [run, setRun] = useState<ArchiveRunSummary | null>(null);
  useEffect(() => {
    const source = new EventSource("/api/events");
    source.onmessage = (message: MessageEvent<string>) => {
      const event = JSON.parse(message.data) as AgentEvent;
      if (event.type === "archiveRun") {
        setRun(event.run);
      }
    };
    return () => source.close();
  }, []);
  return run;
}
