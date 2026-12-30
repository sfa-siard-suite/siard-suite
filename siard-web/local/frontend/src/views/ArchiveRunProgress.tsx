import Box from "@mui/material/Box";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import { useTranslation } from "react-i18next";
import type { components } from "../api/schema";

type Running = components["schemas"]["ArchiveRunRunning"];

/** What a running run is doing (add-archive-run design D9). */
export default function ArchiveRunProgress({
  dbName,
  kind,
  state,
}: {
  dbName: string;
  kind: "full" | "metadata";
  state: Running;
}) {
  const { t } = useTranslation();
  const { phase, percent, tablesDone, tablesTotal } = state;
  const showTables = phase === "records" && tablesTotal > 0;
  return (
    <Box sx={{ display: "grid", gap: 1, overflowWrap: "anywhere" }}>
      <Typography component="h1" variant="h5">
        {kind === "full" ? t("archiveRun.title", { name: dbName }) : dbName}
      </Typography>
      <Typography>{activity()}</Typography>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
        <LinearProgress
          // a metadata run has no percentage
          variant={phase === "saving" ? "indeterminate" : "determinate"}
          value={phase === "saving" ? undefined : percent}
          aria-label={t("archiveRun.progress")}
          sx={{ flexGrow: 1 }}
        />
        {phase !== "saving" && (
          <Typography sx={{ whiteSpace: "nowrap" }}>{percent} %</Typography>
        )}
      </Box>
      {showTables && (
        <Typography variant="body2" color="textSecondary">
          {t("archiveRun.tablesDone", { done: tablesDone, total: tablesTotal })}
        </Typography>
      )}
    </Box>
  );

  function activity() {
    if (state.cancelling) {
      return t("archiveRun.cancelling");
    }
    if (phase === "structure") {
      return t("archiveRun.structure");
    }
    if (phase === "saving") {
      return t("archiveRun.savingMetadata");
    }
    if (state.table) {
      return t("archiveRun.table", { table: tableName(state) });
    }
    // no table: before the first one, or after the last one, while the file is completed
    return showTables ? t("archiveRun.finishing") : t("archiveRun.records");
  }
}

/** `schema.table`, as in the result. */
export function tableName({
  schema,
  table,
}: {
  schema?: string;
  table?: string;
}) {
  return [schema, table].filter(Boolean).join(".");
}
