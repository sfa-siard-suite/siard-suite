import CloseIcon from "@mui/icons-material/Close";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { TFunction } from "i18next";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ReasonedButton } from "./editing/DraftActions";
import {
  currentCell,
  type SearchState,
  type SearchStatus,
  useTableSearch,
} from "./tableSearchState";

export interface Match {
  row: number;
  column: number;
}

interface TableSearchProps {
  archiveId: string;
  /** The table's schema index and its index in that schema. */
  schemaIndex: number;
  tableIndex: number;
  /** The 1-based page the grid shows, and its size. */
  page: number;
  pageSize: number;
  /** The table's number of rows. */
  total: number;
  /** The table's column names, for announcing a match. */
  columnNames: string[];
  /** Called with the match to show, or null when there is none. */
  onMatch: (match: Match | null) => void;
}

// read by screen readers only
const VISUALLY_HIDDEN = {
  position: "absolute",
  width: 1,
  height: 1,
  margin: "-1px",
  padding: 0,
  border: 0,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;

/**
 * Search field with Previous and Next, and a status line for a search that runs longer (spec requirements
 * "Next steps through every matching cell" to "Table search is announced to screen readers"). The state and
 * its requests are in `useTableSearch` (improve-table-search D3).
 */
export function TableSearch({
  archiveId,
  schemaIndex,
  tableIndex,
  page,
  pageSize,
  total,
  columnNames,
  onMatch,
}: TableSearchProps) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const { state, dispatch, showProgress } = useTableSearch(
    archiveId,
    schemaIndex,
    tableIndex,
    query,
    matchCase,
  );
  const cell = currentCell(state);
  const searching = state.status.kind === "searching";
  const formatNumber = new Intl.NumberFormat(i18n.language).format;

  // the host's callback may change with each render; only a new cell is shown
  const onMatchRef = useRef(onMatch);
  useEffect(() => {
    onMatchRef.current = onMatch;
  }, [onMatch]);
  useEffect(() => {
    onMatchRef.current(cell && { row: cell.row, column: cell.column });
  }, [cell]);

  function previous() {
    dispatch({ type: "previous" });
  }

  const statusText = statusLine(
    state,
    showProgress,
    total,
    columnNames,
    formatNumber,
    t,
  );

  return (
    <Box sx={{ mb: 1 }}>
      <Box
        component="form"
        sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center" }}
        onSubmit={(event) => {
          event.preventDefault();
          dispatch({ type: "next", page, pageSize });
        }}
      >
        <TextField
          size="small"
          label={t("search.table.dialog.search")}
          value={query}
          slotProps={{ htmlInput: { maxLength: 200 } }}
          onChange={(event) => {
            setQuery(event.target.value);
            dispatch({ type: "reset" });
          }}
          onKeyDown={(event) => {
            // Shift+Enter goes back; without preventDefault the browser would also submit the form (Next)
            if (event.key === "Enter" && event.shiftKey) {
              event.preventDefault();
              previous();
            }
          }}
        />
        <FormControlLabel
          control={
            <Checkbox
              checked={matchCase}
              onChange={(event) => {
                setMatchCase(event.target.checked);
                dispatch({ type: "reset" });
              }}
            />
          }
          label={t("archive.search.matchCase")}
        />
        <ReasonedButton
          reason={
            state.historyIndex > 0 ? null : t("archive.search.previousDisabled")
          }
          tooltip={t("archive.search.previous")}
          onClick={previous}
        >
          {t("button.previous")}
        </ReasonedButton>
        <Button
          type="submit"
          variant="outlined"
          disabled={query === "" || searching}
        >
          {t("button.next")}
        </Button>
      </Box>
      {/* keeps the height of one status line with its small buttons (31 px) when empty, so the grid below
          does not move when the line appears or goes */}
      <Box sx={{ mt: 1, minHeight: 31 }}>
        {statusText && (
          <Box
            data-testid="search-status"
            sx={{
              display: "flex",
              flexWrap: "wrap",
              gap: 1,
              alignItems: "center",
            }}
          >
            <Typography variant="body2">{statusText}</Typography>
            {searching && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => dispatch({ type: "stop" })}
              >
                {t("archive.search.stop")}
              </Button>
            )}
            {state.status.kind === "stopped" && (
              <>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => dispatch({ type: "continue" })}
                >
                  {t("archive.search.continue")}
                </Button>
                <Tooltip title={t("archive.search.dismiss")}>
                  <IconButton
                    size="small"
                    aria-label={t("archive.search.dismiss")}
                    onClick={() => dispatch({ type: "dismiss" })}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </>
            )}
          </Box>
        )}
      </Box>
      <Box role="status" data-testid="search-announcement" sx={VISUALLY_HIDDEN}>
        {announcement(state, showProgress, columnNames, formatNumber, t)}
      </Box>
    </Box>
  );
}

/**
 * The row a running or stopped search has reached, counted from 1: the last row an answer covered, or, before the
 * first answer of its phase, the row the phase starts at, so that it never lies before where the search started.
 */
function rowReached(
  status: Extract<SearchStatus, { kind: "searching" | "stopped" }>,
) {
  return Math.max(
    status.nextRow,
    status.phase === "main" ? status.origin.startRow + 1 : 1,
  );
}

/**
 * Whether a stopped search has no answer yet that searched rows: stopped before the first answer of its main phase.
 * After the wrap, the rows from the start to the end were searched.
 */
function searchedNothing(status: Extract<SearchStatus, { kind: "stopped" }>) {
  return status.phase === "main" && status.nextRow <= status.origin.startRow;
}

/** The visible status line; rows count from 1. */
function statusLine(
  state: SearchState,
  showProgress: boolean,
  total: number,
  columnNames: string[],
  formatNumber: (value: number) => string,
  t: TFunction,
): string {
  const { status } = state;
  switch (status.kind) {
    case "searching": {
      if (!showProgress) {
        return "";
      }
      return status.phase === "main"
        ? t("archive.search.searching", {
            first: formatNumber(status.origin.startRow + 1),
            current: formatNumber(rowReached(status)),
            total: formatNumber(total),
          })
        : t("archive.search.wrapped", {
            current: formatNumber(rowReached(status)),
            total: formatNumber(total),
          });
    }
    case "stopped":
      if (searchedNothing(status)) {
        return t("archive.search.stoppedAtStart", {
          current: formatNumber(rowReached(status)),
        });
      }
      return t("archive.search.stopped", {
        current: formatNumber(rowReached(status)),
        first: formatNumber(status.origin.startRow + 1),
      });
    case "ended":
      return t(
        status.startedFromMatch
          ? "archive.search.noOther"
          : "archive.search.none",
      );
    case "foundAfterWrap":
    case "idle":
      return matchText(state, columnNames, formatNumber, t);
  }
}

/**
 * The current match, shown and announced alike: its row, counted from 1, and its column's name, and whether it was
 * found after continuing from the beginning.
 */
function matchText(
  state: SearchState,
  columnNames: string[],
  formatNumber: (value: number) => string,
  t: TFunction,
): string {
  const cell = currentCell(state);
  if (!cell) {
    return "";
  }
  return t(
    state.status.kind === "foundAfterWrap"
      ? "archive.search.matchAfterWrap"
      : "archive.search.match",
    {
      row: formatNumber(cell.row + 1),
      column: columnNames[cell.column] ?? "",
    },
  );
}

/** What screen readers hear: only changes of state, never the progress numbers. */
function announcement(
  state: SearchState,
  showProgress: boolean,
  columnNames: string[],
  formatNumber: (value: number) => string,
  t: TFunction,
): string {
  const { status } = state;
  switch (status.kind) {
    case "searching":
      if (!showProgress) {
        return "";
      }
      return t(
        status.phase === "main"
          ? "archive.search.announce.searching"
          : "archive.search.announce.wrapped",
      );
    case "stopped":
      return t(
        searchedNothing(status)
          ? "archive.search.stoppedAtStart"
          : "archive.search.announce.stopped",
        { current: formatNumber(rowReached(status)) },
      );
    case "ended":
      return t(
        status.startedFromMatch
          ? "archive.search.noOther"
          : "archive.search.none",
      );
    case "foundAfterWrap":
    case "idle":
      return matchText(state, columnNames, formatNumber, t);
  }
}
