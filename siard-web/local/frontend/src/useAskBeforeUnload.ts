import { useEffect } from "react";

/** While `asks`, the browser asks before this window is closed or reloaded. */
export function useAskBeforeUnload(asks: boolean) {
  useEffect(() => {
    if (!asks) {
      return undefined;
    }
    const warn = (event: BeforeUnloadEvent) => {
      // the standard way: Chrome and Edge from 119, Firefox and Safari ask on it
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [asks]);
}
