import { useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { visuallyHidden } from "@mui/utils";
import { Trans, useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import {
  ReasonedButton,
  startPageArchive,
  startPageArchiveRed,
  startPageDatabase,
  startPageDatabaseRed,
  startPageExport,
  startPageExportRed,
  startPageArrow,
} from "@siard-web/shared";
import { useRunningArchiveRun } from "../api/events";
import "./StartView.css";

type Action = "archive" | "open" | "upload" | "export";

/** Start page; the upload entry point follows with its feature. */
export default function StartView() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [hovered, setHovered] = useState<Action | null>(null);
  const [focused, setFocused] = useState<Action | null>(null);
  const running = useRunningArchiveRun();
  const pointed = hovered ?? focused;
  // no other database can be archived during a run (add-archive-run design D8)
  const active = running && pointed === "archive" ? null : pointed;
  const action = (name: Action) => (
    <ReasonedButton
      variant="contained"
      className="workflow-button"
      data-action={name}
      reason={
        name === "archive" && running
          ? t("archiveRun.wait", { name: running.dbName })
          : null
      }
      onClick={
        name === "archive"
          ? () => navigate("/archive")
          : name === "open"
            ? () => navigate("/open")
            : name === "export"
              ? () => navigate("/export")
              : () => undefined
      }
      onPointerEnter={() => setHovered(name)}
      onPointerLeave={() => setHovered(null)}
      onFocus={() => setFocused(name)}
      onBlur={() => setFocused(null)}
    >
      {t(`startPage.${name}`)}
    </ReasonedButton>
  );
  const arrow = (name: Exclude<Action, "open">) => (
    <Box className="workflow-arrow" aria-hidden="true">
      <img src={startPageArrow} alt="" width="272" height="36" />
      {active === name && (
        <span className="workflow-dot" data-testid={`${name}-dot`} />
      )}
    </Box>
  );
  return (
    <>
      <Box component="section" aria-label="SIARD" className="start-overview">
        <Typography component="h1" sx={visuallyHidden}>
          {t("welcome.text")}
        </Typography>
        <Typography component="p" className="archive-description">
          <Trans
            i18nKey="startPage.archiveDescription"
            components={{ strong: <strong /> }}
          />
        </Typography>
        <Box className="archive-flow">
          <img
            data-testid="source-database"
            src={
              active === "archive" ? startPageDatabaseRed : startPageDatabase
            }
            alt=""
            width="64"
            height="64"
          />
          <Box className="workflow-path">
            {arrow("archive")}
            {action("archive")}
          </Box>
        </Box>
        <Box className="siard-flow">
          <img
            className="siard-illustration"
            data-testid="siard"
            src={active ? startPageArchiveRed : startPageArchive}
            alt=""
            width="171"
            height="209"
          />
          {action("open")}
          <Typography component="p">
            <Trans
              i18nKey="startPage.openDescription"
              components={{ strong: <strong /> }}
            />
          </Typography>
        </Box>
        <Typography component="p" className="destination-description">
          <Trans
            i18nKey="startPage.destinationDescription"
            components={{ strong: <strong /> }}
          />
        </Typography>
        <Box className="destination-flows">
          <Box className="destination-flow" data-testid="upload-flow">
            <Box className="workflow-path">
              {arrow("upload")}
              {action("upload")}
            </Box>
            <img
              data-testid="destination-database"
              src={
                active === "upload" ? startPageDatabaseRed : startPageDatabase
              }
              alt=""
              width="64"
              height="64"
            />
          </Box>
          <Box className="destination-flow" data-testid="export-flow">
            <Box className="workflow-path">
              {arrow("export")}
              {action("export")}
            </Box>
            <img
              data-testid="destination-table"
              src={active === "export" ? startPageExportRed : startPageExport}
              alt=""
              width="65"
              height="81"
            />
          </Box>
        </Box>
      </Box>
    </>
  );
}
