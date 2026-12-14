import {
  createContext,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useNavigate } from "react-router";

/** Asks before leaving, e.g. with the leave dialog; calls `proceed` when the user may leave. */
export type Guard = (proceed: () => void) => void;

interface Guards {
  guard: Guard | null;
  setGuard: (guard: Guard | null) => void;
}

const LeaveGuardContext = createContext<Guards>({
  guard: null,
  setGuard: () => {},
});

/** Holds the guard of the shown page for the app's own links (design D8 of edit-archive-metadata). */
export function LeaveGuardProvider({ children }: { children: ReactNode }) {
  const [guard, setGuardState] = useState<Guard | null>(null);
  // a function in state is stored through an updater
  const setGuard = useCallback(
    (next: Guard | null) => setGuardState(() => next),
    [],
  );
  const value = useMemo(() => ({ guard, setGuard }), [guard, setGuard]);
  return (
    <LeaveGuardContext.Provider value={value}>
      {children}
    </LeaveGuardContext.Provider>
  );
}

/** Makes the app's links ask `guard` before leaving the page, while the page shows it; null asks nothing. */
export function useLeaveGuard(guard: Guard | null) {
  const { setGuard } = useContext(LeaveGuardContext);
  useEffect(() => {
    setGuard(guard);
    return () => setGuard(null);
  }, [guard, setGuard]);
}

/** The `onClick` of an app link to `to`: with a guard, the link only navigates once the guard lets it. */
export function useGuardedClick(to: string) {
  const { guard } = useContext(LeaveGuardContext);
  const navigate = useNavigate();
  return (event: MouseEvent) => {
    if (guard) {
      event.preventDefault();
      guard(() => void navigate(to));
    }
  };
}
