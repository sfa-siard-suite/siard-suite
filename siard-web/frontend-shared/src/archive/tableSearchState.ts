import { useContext, useEffect, useReducer, useRef, useState } from "react";
import { coreFetchClient } from "../api/core";
import { ReportErrorContext } from "./errors";

/** A matching cell, with every matching column of its row (improve-table-search D1). */
export interface MatchCell {
  row: number;
  column: number;
  columns: number[];
}

/** One search request: rows after `afterRow` and before `untilRow`. */
export interface SearchRequest {
  afterRow: number;
  untilRow?: number;
}

/** Where a search started: after a match, or at the first row of the page shown. */
interface Origin {
  startCell: MatchCell | null;
  /** The first row the search reads. */
  startRow: number;
  /** The 1-based page shown when the search started. */
  startPage: number;
}

type Phase = "main" | "wrapped";

export type SearchStatus =
  | { kind: "idle" }
  | {
      kind: "searching";
      origin: Origin;
      phase: Phase;
      /** The next row to read, as far as known. */
      nextRow: number;
      request: SearchRequest;
    }
  | { kind: "stopped"; origin: Origin; phase: Phase; nextRow: number }
  | { kind: "ended"; startedFromMatch: boolean }
  | { kind: "foundAfterWrap" };

/** The search's state (design D3): the visited cells, the current one, and what the search does. */
export interface SearchState {
  history: MatchCell[];
  /** The current cell in `history`, or -1. */
  historyIndex: number;
  status: SearchStatus;
}

/** A response of the search API. */
export interface SearchResponse {
  found?: boolean;
  row?: number;
  columns: number[];
  complete?: boolean;
  nextRow?: number;
}

export type SearchAction =
  /** Next, with the 1-based page shown and the page size. */
  | { type: "next"; page: number; pageSize: number }
  | { type: "previous" }
  | { type: "stop" }
  | { type: "continue" }
  | { type: "dismiss" }
  | { type: "reset" }
  | { type: "answer"; response: SearchResponse };

export const MAX_HISTORY = 1000;

export const emptySearch: SearchState = {
  history: [],
  historyIndex: -1,
  status: { kind: "idle" },
};

export function currentCell(state: SearchState): MatchCell | null {
  return state.history[state.historyIndex] ?? null;
}

/** Appends a visited cell, dropping the oldest beyond MAX_HISTORY. */
function addMatchToHistory(
  state: SearchState,
  cell: MatchCell,
  status: SearchStatus,
): SearchState {
  const history = [
    ...state.history.slice(0, state.historyIndex + 1),
    cell,
  ].slice(-MAX_HISTORY);
  return { history, historyIndex: history.length - 1, status };
}

/** The row a wrapped search ends before (design D4). */
function wrapUntil(origin: Origin) {
  return origin.startCell ? origin.startCell.row : origin.startRow;
}

function start(state: SearchState, origin: Origin): SearchState {
  return {
    ...state,
    status: {
      kind: "searching",
      origin,
      phase: "main",
      nextRow: origin.startRow,
      request: { afterRow: origin.startRow - 1 },
    },
  };
}

function resume(
  state: SearchState,
  status: Extract<SearchStatus, { kind: "stopped" }>,
): SearchState {
  return {
    ...state,
    status: {
      ...status,
      kind: "searching",
      request: {
        afterRow: status.nextRow - 1,
        untilRow:
          status.phase === "wrapped" ? wrapUntil(status.origin) : undefined,
      },
    },
  };
}

/** The end of a search that found nothing more: the start row's cells left of the start cell come last. */
function finish(state: SearchState, origin: Origin): SearchState {
  const { startCell } = origin;
  const leftColumn = startCell?.columns.find(
    (column) => column < startCell.column,
  );
  if (startCell && leftColumn !== undefined) {
    return addMatchToHistory(
      state,
      { ...startCell, column: leftColumn },
      { kind: "foundAfterWrap" },
    );
  }
  return {
    ...state,
    status: { kind: "ended", startedFromMatch: startCell !== null },
  };
}

function next(state: SearchState, page: number, pageSize: number): SearchState {
  const { status } = state;
  if (status.kind === "searching") {
    return state;
  }
  // Next after Stop on the page where the search started continues it (design D6)
  if (status.kind === "stopped" && status.origin.startPage === page) {
    return resume(state, status);
  }
  const current = currentCell(state);
  if (current && Math.floor(current.row / pageSize) + 1 === page) {
    if (state.historyIndex < state.history.length - 1) {
      return {
        ...state,
        historyIndex: state.historyIndex + 1,
        status: { kind: "idle" },
      };
    }
    const rightColumn = current.columns.find(
      (column) => column > current.column,
    );
    if (rightColumn !== undefined) {
      return addMatchToHistory(
        state,
        { ...current, column: rightColumn },
        { kind: "idle" },
      );
    }
    return start(state, {
      startCell: current,
      startRow: current.row + 1,
      startPage: page,
    });
  }
  // from the page shown: the visited matches no longer connect (design D6)
  return start(emptySearch, {
    startCell: null,
    startRow: (page - 1) * pageSize,
    startPage: page,
  });
}

function applyResponse(
  state: SearchState,
  response: SearchResponse,
): SearchState {
  const { status } = state;
  if (status.kind !== "searching") {
    return state;
  }
  if (
    response.found &&
    response.row !== undefined &&
    response.columns.length > 0
  ) {
    return addMatchToHistory(
      state,
      {
        row: response.row,
        column: response.columns[0],
        columns: response.columns,
      },
      status.phase === "wrapped"
        ? { kind: "foundAfterWrap" }
        : { kind: "idle" },
    );
  }
  // the budget ran out before a match
  if (!response.complete && response.nextRow !== undefined) {
    return {
      ...state,
      status: {
        ...status,
        nextRow: response.nextRow,
        request: { ...status.request, afterRow: response.nextRow - 1 },
      },
    };
  }
  const until = wrapUntil(status.origin);
  if (status.phase === "main" && until > 0) {
    return {
      ...state,
      status: {
        ...status,
        phase: "wrapped",
        nextRow: 0,
        request: { afterRow: -1, untilRow: until },
      },
    };
  }
  return finish(state, status.origin);
}

/** The transitions of the table search (design D3 to D6). */
export function searchReducer(
  state: SearchState,
  action: SearchAction,
): SearchState {
  switch (action.type) {
    case "next":
      return next(state, action.page, action.pageSize);
    case "previous":
      return state.historyIndex > 0
        ? {
            ...state,
            historyIndex: state.historyIndex - 1,
            status: { kind: "idle" },
          }
        : state;
    case "stop":
      return state.status.kind === "searching"
        ? {
            ...state,
            status: {
              kind: "stopped",
              origin: state.status.origin,
              phase: state.status.phase,
              nextRow: state.status.nextRow,
            },
          }
        : state;
    case "continue":
      return state.status.kind === "stopped"
        ? resume(state, state.status)
        : state;
    case "dismiss":
      return state.status.kind === "stopped"
        ? { ...state, status: { kind: "idle" } }
        : state;
    case "reset":
      return emptySearch;
    case "answer":
      return applyResponse(state, action.response);
  }
}

/** A search that runs longer than this shows its progress (spec "Table search shows its progress"). */
export const PROGRESS_DELAY_MS = 500;

/**
 * The search state of one table, which sends each request the state asks for and feeds its response
 * back (design D3). A request whose state was left (Stop, Previous, a reset) is ignored when it responds.
 */
export function useTableSearch(
  archiveId: string,
  schemaIndex: number,
  tableIndex: number,
  query: string,
  matchCase: boolean,
) {
  const report = useContext(ReportErrorContext);
  // a new reporter after a re-render must not send the request again
  const reportRef = useRef(report);
  useEffect(() => {
    reportRef.current = report;
  }, [report]);
  const [state, dispatch] = useReducer(searchReducer, emptySearch);
  const [delayElapsed, setDelayElapsed] = useState(false);
  const request =
    state.status.kind === "searching" ? state.status.request : null;
  const searching = request !== null;

  useEffect(() => {
    if (!request) {
      return;
    }
    let live = true;
    coreFetchClient
      .GET("/api/archives/{archiveId}/schemas/{s}/tables/{t}/search", {
        params: {
          path: { archiveId, s: schemaIndex, t: tableIndex },
          query: { q: query, matchCase, ...request },
        },
      })
      .then(({ data }) => {
        if (live) {
          dispatch(
            data ? { type: "answer", response: data } : { type: "reset" },
          );
        }
      })
      .catch((error: unknown) => {
        // a closed archive or a lost session replaces the browser's content, as for any other request
        if (live) {
          dispatch({ type: "reset" });
          reportRef.current(error);
        }
      });
    return () => {
      live = false;
    };
  }, [request, archiveId, schemaIndex, tableIndex, query, matchCase]);

  // the progress shows only for a search that runs longer than PROGRESS_DELAY_MS
  useEffect(() => {
    if (!searching) {
      return;
    }
    const timer = setTimeout(() => setDelayElapsed(true), PROGRESS_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setDelayElapsed(false);
    };
  }, [searching]);

  return { state, dispatch, showProgress: searching && delayElapsed };
}
