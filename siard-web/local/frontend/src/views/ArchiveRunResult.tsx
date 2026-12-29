import { type ReactNode, useCallback, useId, useState } from "react";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { ApiError, fetchClient, isUnauthorized } from "../api/client";
import { usePrimaryAction } from "../wizard/WizardActionsContext";
import { tableName } from "./ArchiveRunProgress";
import { openFailureKey } from "./openFailure";
import type { ArchiveRun } from "./useArchiveRun";

/** What a run has written and where (add-archive-run design D9). */
export default function ArchiveRunResult({
  run,
  records,
  onBackToMetadata,
  onSessionLost,
}: {
  run: ArchiveRun;
  /** The number of records; absent after a metadata run. */
  records: number | undefined;
  onBackToMetadata: () => void;
  onSessionLost: () => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { path: siardFile, writtenLobFolder: lobFolder } = run;
  const full = run.kind === "full";
  const formatNumber = new Intl.NumberFormat(i18n.language);
  const [error, setError] = useState<string | null>(null);
  // a second click while the POST runs would open the archive twice
  const [opening, setOpening] = useState(false);

  /** Shows why the file could not be opened or shown; `other` is the text for anything but a missing file. */
  const failWith = useCallback(
    (
      failure: unknown,
      other: string,
      notFound = t("archiveRun.fileNotFound"),
    ) => {
      if (isUnauthorized(failure)) {
        onSessionLost();
      } else {
        setError(
          failure instanceof ApiError && failure.status === 404
            ? notFound
            : other,
        );
      }
    },
    [onSessionLost, t],
  );

  const openFile = useCallback(async () => {
    setError(null);
    setOpening(true);
    try {
      const { data } = await fetchClient.POST("/api/archive-files", {
        body: { path: siardFile },
      });
      if (data) {
        void navigate(`/archives/${encodeURIComponent(data.archiveId)}`);
      }
    } catch (failure) {
      failWith(failure, t(openFailureKey(failure)));
    } finally {
      setOpening(false);
    }
  }, [siardFile, navigate, failWith, t]);

  const open = useCallback(() => void openFile(), [openFile]);

  const reveal = async (path: string, notFound: string) => {
    setError(null);
    try {
      await fetchClient.POST("/api/files/reveal", { body: { path } });
    } catch (failure) {
      failWith(failure, t("fileChooser.error.revealFailed"), notFound);
    }
  };

  const home = useCallback(() => void navigate("/"), [navigate]);
  usePrimaryAction({
    label: t("open.home"),
    onClick: home,
    secondary: {
      label: t("archiveRun.open"),
      onClick: open,
      disabled: opening,
    },
    tertiary: full
      ? undefined
      : { label: t("archiveRun.backToMetadata"), onClick: onBackToMetadata },
  });

  return (
    <Box sx={{ display: "grid", gap: 2, overflowWrap: "anywhere" }}>
      <ResultTitle icon={<CheckCircleOutlinedIcon color="success" />}>
        {full ? t("archiveRun.done") : t("archiveRun.metadataSaved")}
      </ResultTitle>
      {full && (
        <Typography>
          {t("archiveRun.recordsArchived", {
            records: formatNumber.format(records ?? 0),
          })}
        </Typography>
      )}
      {full && run.tables.length > 0 && (
        // scrolls inside, so the path and the buttons stay in view
        <TableContainer sx={{ maxHeight: 260 }} tabIndex={0}>
          <Table size="small" stickyHeader aria-label={t("archiveRun.tables")}>
            <TableHead>
              <TableRow>
                <TableCell>{t("archiveRun.tableColumn")}</TableCell>
                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                  {t("archiveRun.recordsColumn")}
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {run.tables.map((table) => (
                <TableRow key={JSON.stringify([table.schema, table.table])}>
                  <TableCell>{tableName(table)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    {formatNumber.format(table.records)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {siardFile !== run.requestedPath && (
        <Alert severity="info">
          {t("archiveRun.differentName", {
            name: run.requestedPath.split(/[\\/]/).pop(),
          })}
        </Alert>
      )}
      <Place
        title={t("archiveRun.location")}
        path={siardFile}
        onReveal={() => void reveal(siardFile, t("archiveRun.fileNotFound"))}
      />
      {lobFolder && (
        <Place
          title={t("archiveMetadata.lobFolder")}
          path={lobFolder}
          onReveal={() =>
            void reveal(lobFolder, t("archiveRun.folderNotFound"))
          }
        >
          <Box sx={{ display: "flex", gap: 1, mt: 1, color: "text.secondary" }}>
            <InfoOutlinedIcon fontSize="small" />
            <Typography variant="body2">
              {run.lobParentFolder
                ? t("archiveMetadata.lobFolderPathHint")
                : t("archiveMetadata.lobFolderMoveHint")}
            </Typography>
          </Box>
        </Place>
      )}
      {error && <Alert severity="error">{error}</Alert>}
    </Box>
  );
}

/** Where something was saved, with button "Show in file browser" and some info. */
function Place({
  title,
  path,
  onReveal,
  children,
}: {
  title: string;
  path: string;
  onReveal: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <div>
      <Typography id={titleId} component="h2" variant="subtitle2">
        {title}
      </Typography>
      <Typography>{path}</Typography>
      {children}
      <Button
        variant="outlined"
        size="small"
        sx={{ mt: 1 }}
        // the page can have this button twice
        aria-describedby={titleId}
        onClick={onReveal}
      >
        {t("fileChooser.reveal")}
      </Button>
    </div>
  );
}

/** The heading of an ended run, with an icon for how it ended, as in the desktop. */
export function ResultTitle({
  icon,
  children,
}: {
  icon: ReactNode;
  children: string;
}) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
      {icon}
      <Typography component="h1" variant="h5">
        {children}
      </Typography>
    </Box>
  );
}
