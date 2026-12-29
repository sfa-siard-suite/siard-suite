import { act } from "@testing-library/react";
import { FakeEventSource } from "./setup";

export const RUNNING = {
  state: "running",
  phase: "records",
  percent: 58,
  schema: "public",
  table: "orders",
  tablesDone: 3,
  tablesTotal: 12,
  cancelling: false,
};

/** The window's event stream reports the current run, by default a running one of `mydb` at 58 percent. */
export function reportRun(changes: object = {}) {
  act(() =>
    FakeEventSource.find("/api/events")!.message({
      type: "archiveRun",
      run: {
        runId: "r1",
        dbName: "mydb",
        kind: "full",
        path: "/data/mydb.siard",
        seen: false,
        state: RUNNING,
        ...changes,
      },
    }),
  );
}
