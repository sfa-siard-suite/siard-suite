import { describe, expect, it } from "vitest";
import {
  currentCell,
  emptySearch,
  MAX_HISTORY,
  type SearchAction,
  type SearchResponse,
  searchReducer,
  type SearchState,
} from "./tableSearchState";

const PAGE_SIZE = 100;

function apply(state: SearchState, ...actions: SearchAction[]) {
  return actions.reduce(searchReducer, state);
}

const next = (page: number): SearchAction => ({
  type: "next",
  page,
  pageSize: PAGE_SIZE,
});
const pageOf = (row: number) => Math.floor(row / PAGE_SIZE) + 1;

const found = (row: number, columns: number[]): SearchAction => ({
  type: "answer",
  response: { found: true, row, columns, complete: false },
});
const budget = (nextRow: number): SearchAction => ({
  type: "answer",
  response: { found: false, columns: [], complete: false, nextRow },
});
const complete: SearchAction = {
  type: "answer",
  response: { found: false, columns: [], complete: true } as SearchResponse,
};

/** The request the state asks for, or null when no search runs. */
function request(state: SearchState) {
  return state.status.kind === "searching" ? state.status.request : null;
}

function cell(state: SearchState) {
  const current = currentCell(state);
  return current && [current.row, current.column];
}

/** A state after Next found the given rows, one after the other, from page 1. */
function visited(...matches: [number, number[]][]) {
  let state = emptySearch;
  for (const [row, columns] of matches) {
    const current = currentCell(state);
    state = apply(state, next(current ? pageOf(current.row) : 1));
    // step over the further columns of the current row first
    while (state.status.kind !== "searching") {
      state = apply(state, next(pageOf(currentCell(state)?.row ?? 0)));
    }
    state = apply(state, found(row, columns));
  }
  return state;
}

// spec requirement "Next steps through every matching cell"
describe("Next", () => {
  it("steps through the matching cells of a row without a request", () => {
    let state = apply(emptySearch, next(1));
    expect(request(state)).toEqual({ afterRow: -1 });

    state = apply(state, found(7, [3, 4]));
    expect(cell(state)).toEqual([7, 3]);

    state = apply(state, next(1));
    expect(cell(state)).toEqual([7, 4]);
    expect(request(state)).toBeNull();
  });

  it("searches after the row once its last matching cell is marked", () => {
    const state = apply(visited([7, [3, 4]]), next(1), next(1));

    expect(request(state)).toEqual({ afterRow: 7 });
  });

  it("does nothing while a search runs", () => {
    const running = apply(emptySearch, next(1));

    expect(apply(running, next(1))).toBe(running);
  });
});

// spec requirement "Previous revisits matches found with Next"
describe("Previous", () => {
  it("goes back and forward through the visited cells without requests", () => {
    let state = visited([7, [3, 4]], [12, [1]]);
    const steps: (number[] | null)[] = [];
    for (const action of [
      { type: "previous" },
      { type: "previous" },
      { type: "previous" },
      next(1),
      next(1),
    ] as SearchAction[]) {
      state = apply(state, action);
      steps.push(cell(state));
      expect(request(state)).toBeNull();
    }

    expect(steps).toEqual([
      [7, 4],
      [7, 3],
      [7, 3],
      [7, 4],
      [12, 1],
    ]);
  });

  it("changes nothing when there is nothing to go back to", () => {
    expect(apply(emptySearch, { type: "previous" })).toBe(emptySearch);
    const first = visited([7, [3]]);
    expect(apply(first, { type: "previous" })).toBe(first);
  });

  it("does not depend on the page shown", () => {
    // after paging to page 3, Previous still goes to the match before the current one
    const state = apply(visited([300, [1]], [750, [1]]), { type: "previous" });

    expect(cell(state)).toEqual([300, 1]);
  });

  it("ends a running search", () => {
    const running = apply(visited([7, [1]], [12, [1]]), next(1));
    expect(running.status.kind).toBe("searching");

    const state = apply(running, { type: "previous" });

    expect(state.status.kind).toBe("idle");
    expect(cell(state)).toEqual([7, 1]);
  });

  it(`remembers at most ${MAX_HISTORY} cells`, () => {
    let state = apply(emptySearch, next(1), found(0, [0]));
    for (let row = 1; row <= MAX_HISTORY; row++) {
      state = apply(state, next(pageOf(row - 1)), found(row, [0]));
    }
    expect(state.history).toHaveLength(MAX_HISTORY);

    for (let i = 0; i < MAX_HISTORY; i++) {
      state = apply(state, { type: "previous" });
    }

    expect(cell(state)).toEqual([1, 0]);
    expect(state.historyIndex).toBe(0);
  });
});

// spec requirement "Table search continues from the beginning"
describe("wrap-around", () => {
  it("continues from the beginning up to the start and marks a match found there", () => {
    let state = apply(visited([749, [1]]), next(8));
    expect(request(state)).toEqual({ afterRow: 749 });

    state = apply(state, complete);
    expect(request(state)).toEqual({ afterRow: -1, untilRow: 749 });

    state = apply(state, found(20, [2]));
    expect(cell(state)).toEqual([20, 2]);
    expect(state.status.kind).toBe("foundAfterWrap");
  });

  it("ends with no other match when the start match is the only one", () => {
    const state = apply(visited([749, [1]]), next(8), complete, complete);

    expect(state.status).toEqual({ kind: "ended", startedFromMatch: true });
    expect(cell(state)).toEqual([749, 1]);
  });

  it("offers the start row's cells left of the start cell last", () => {
    // visited 749/1 and 749/4; the search after 749/4 wraps and comes back to 749/1
    let state = apply(visited([749, [1, 4]]), next(8), next(8));
    expect(cell(state)).toEqual([749, 4]);
    expect(request(state)).toEqual({ afterRow: 749 });

    state = apply(state, complete, complete);

    expect(cell(state)).toEqual([749, 1]);
    expect(state.status.kind).toBe("foundAfterWrap");
  });

  it("covers the rows before the page shown when no match was found", () => {
    let state = apply(emptySearch, next(3));
    expect(request(state)).toEqual({ afterRow: 199 });

    state = apply(state, budget(5000), complete);
    expect(request(state)).toEqual({ afterRow: -1, untilRow: 200 });

    state = apply(state, complete);
    expect(state.status).toEqual({ kind: "ended", startedFromMatch: false });
  });

  it("does not wrap a search that started at row 0", () => {
    const state = apply(emptySearch, next(1), complete);

    expect(state.status).toEqual({ kind: "ended", startedFromMatch: false });
  });
});

// spec requirement "Table search shows its progress and can be stopped"
describe("Stop and Continue", () => {
  function stopped() {
    return apply(visited([749, [1]]), next(8), budget(5750), budget(10750), {
      type: "stop",
    });
  }

  it("keeps where the search stopped", () => {
    const state = stopped();

    expect(state.status).toMatchObject({
      kind: "stopped",
      nextRow: 10750,
      origin: { startRow: 750 },
    });
    expect(request(state)).toBeNull();
  });

  it("continues with Continue, also after paging", () => {
    expect(request(apply(stopped(), { type: "continue" }))).toEqual({
      afterRow: 10749,
    });
  });

  it("continues with Next on the page where the search started", () => {
    expect(request(apply(stopped(), next(8)))).toEqual({ afterRow: 10749 });
  });

  it("drops the stopped search and the history with Next on another page", () => {
    const state = apply(stopped(), next(3));

    expect(request(state)).toEqual({ afterRow: 199 });
    expect(state.history).toEqual([]);
  });

  it("keeps the end row of a stopped wrapped search", () => {
    const state = apply(
      visited([749, [1]]),
      next(8),
      complete,
      budget(300),
      { type: "stop" },
      { type: "continue" },
    );

    expect(request(state)).toEqual({ afterRow: 299, untilRow: 749 });
  });

  it("closes the stopped line without touching the match", () => {
    const state = apply(stopped(), { type: "dismiss" });

    expect(state.status.kind).toBe("idle");
    expect(cell(state)).toEqual([749, 1]);
  });
});

// spec requirement "Where the table search starts and when it starts over"
describe("start and reset", () => {
  it("starts at the first row of the page shown", () => {
    expect(request(apply(emptySearch, next(500)))).toEqual({
      afterRow: 49899,
    });
  });

  it("starts over on reset", () => {
    const state = apply(visited([7, [1]], [12, [1]]), { type: "reset" });

    expect(state).toEqual(emptySearch);
  });

  it("searches after the match while its page is shown", () => {
    expect(request(apply(visited([7, [1]]), next(1)))).toEqual({
      afterRow: 7,
    });
  });
});
