import { useCallback } from "react";
import ErrorOutlinedIcon from "@mui/icons-material/ErrorOutlined";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, useNavigate } from "react-router";
import type { components } from "../api/schema";
import { usePrimaryAction } from "../wizard/WizardActionsContext";
import { tableName } from "./ArchiveRunProgress";
import { ResultTitle } from "./ArchiveRunResult";

/** Why a run failed (add-archive-run design D9). */
export default function ArchiveRunFailure({
  failure,
  onBackToMetadata,
}: {
  failure: components["schemas"]["ArchiveRunFailed"];
  onBackToMetadata: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const home = useCallback(() => void navigate("/"), [navigate]);
  usePrimaryAction({
    label: t("archiveRun.backToMetadata"),
    onClick: onBackToMetadata,
    secondary: { label: t("open.home"), onClick: home },
  });
  return (
    <Box sx={{ display: "grid", gap: 1, overflowWrap: "anywhere" }}>
      <ResultTitle icon={<ErrorOutlinedIcon color="error" />}>
        {t("archiveRun.failed")}
      </ResultTitle>
      <Typography>
        {t(`archiveRun.problem.${failure.problem}`)}
        {failure.problem === "other" && (
          <>
            {" "}
            <Link component={RouterLink} to="/log">
              {t("archiveRun.showLog")}
            </Link>
          </>
        )}
      </Typography>
      {failure.table && (
        <Typography>
          {t("archiveRun.failedTable", { table: tableName(failure) })}
        </Typography>
      )}
      <Typography>{t("archiveRun.noFile")}</Typography>
    </Box>
  );
}
