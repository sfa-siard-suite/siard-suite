import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { PaneTitle } from "./PaneTitle";

/** A view's query and columns; views have no rows in a SIARD archive. */
export function ViewView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const { s, v } = useParams();
  const view = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}/views/{v}",
    {
      params: { path: { archiveId, s: Number(s), v: Number(v) } },
    },
  );
  useReportError(view.error);
  return (
    <>
      <PaneTitle>{view.data?.name}</PaneTitle>
      {view.data?.query && (
        <Typography
          component="pre"
          variant="body2"
          sx={{ whiteSpace: "pre-wrap" }}
        >
          {view.data.query}
        </Typography>
      )}
      <Table size="small" aria-label={t("tableContainer.title.columns")}>
        <TableHead>
          <TableRow>
            <TableCell>{t("tableContainer.table.header.columnName")}</TableCell>
            <TableCell>{t("tableContainer.table.header.columnType")}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {(view.data?.columns ?? []).map((column) => (
            <TableRow key={column.position}>
              <TableCell>{column.name}</TableCell>
              <TableCell>{column.type}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
