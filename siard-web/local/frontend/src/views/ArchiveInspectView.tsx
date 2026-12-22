import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Link as RouterLink,
  useLocation,
  useNavigate,
  useParams,
} from "react-router";
import { ArchiveBrowser, type SaveAsTarget } from "@siard-web/shared";
import { $api, ApiError, fetchClient, isUnauthorized } from "../api/client";
import { useFileChooser } from "../files/useFileChooser";
import ExportDialog from "./ExportDialog";
import InspectActions from "./InspectActions";

/**
 * Closes an archive in the agent and forgets its cached answers, so coming back to its address shows that it is no
 * longer open. Errors are ignored: leaving goes ahead anyway (closed, evicted, no session).
 */
function closeArchive(queryClient: QueryClient, archiveId: string) {
  queryClient.removeQueries({
    predicate: ({ queryKey }) =>
      (
        queryKey[2] as
          { params?: { path?: { archiveId?: string } } } | undefined
      )?.params?.path?.archiveId === archiveId,
  });
  fetchClient
    .DELETE("/api/archives/{archiveId}", {
      params: { path: { archiveId } },
    })
    .catch(() => undefined);
}

/**
 * The inspect workflow (design D7, spec "Inspect workflow"): browses an archive the start page
 * opened by its path. Only the archive id is in the URL; the file location path never is. The archive's metadata
 * can be edited, saved in place or saved as another file (edit-archive-metadata design D1, D6, D13).
 */
export default function ArchiveInspectView() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { archiveId = "" } = useParams();
  const queryClient = useQueryClient();
  const [sessionLost, setSessionLost] = useState(false);
  const onUnauthorized = useCallback(() => setSessionLost(true), []);
  // the start page's Export opens the dialog once; the state is then dropped, so a reload does not open it again
  const location = useLocation();
  const [exporting, setExporting] = useState(
    (location.state as { export?: boolean } | null)?.export === true,
  );
  const [exportBusy, setExportBusy] = useState(false);
  useEffect(() => {
    if ((location.state as { export?: boolean } | null)?.export) {
      void navigate(location.pathname, { replace: true, state: null });
    }
  }, [location, navigate]);
  // same query key as the browser's own archive query, so this sends no extra request. It only reads the
  // browser's answers: it never refetches by itself, so a lost archive's list of unsaved changes is not
  // replaced when the window gets the focus again (edit-archive-metadata design D16)
  const archive = $api.useQuery(
    "get",
    "/api/archives/{archiveId}",
    { params: { path: { archiveId } } },
    { refetchOnWindowFocus: false, refetchOnReconnect: false },
  );

  const { choose, chooser } = useFileChooser();
  // the archive shown now; Save as replaces it before showing the new one (edit-metadata-page-navigation D3)
  const current = useRef(archiveId);
  // the address moved to another archive without leaving this page, e.g. back after a Save as: the shown
  // archive is left.
  useEffect(() => {
    if (archiveId !== current.current) {
      closeArchive(queryClient, current.current);
      current.current = archiveId;
    }
  }, [archiveId, queryClient]);
  // leaving the page closes the shown archive (D4). Deferred: StrictMode unmounts and mounts once more in
  // development, and that mount cancels it. A reload or a closed tab runs no cleanup, so it closes nothing
  const pendingClose = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    clearTimeout(pendingClose.current);
    return () => {
      pendingClose.current = setTimeout(() =>
        closeArchive(queryClient, current.current),
      );
    };
  }, [queryClient]);

  const saveAs = useMemo<SaveAsTarget>(
    () => ({
      choose: () => choose({ mode: "save", extension: ".siard" }),
      save: async (path, request) => {
        const { data } = await fetchClient.POST(
          "/api/archive-files/{archiveId}/save-as",
          { params: { path: { archiveId } }, body: { path, ...request } },
        );
        if (!data) {
          throw new Error("save-as answered without an archive id");
        }
        return data.archiveId;
      },
      onSaved: (newId, { open }) => {
        current.current = newId;
        if (open) {
          void navigate(`/archives/${encodeURIComponent(newId)}`);
        }
      },
    }),
    [archiveId, choose, navigate],
  );

  // a thrown ApiError, which the generated error type does not know
  const error: unknown = archive.error;
  if (sessionLost || isUnauthorized(error)) {
    return <Alert severity="warning">{t("session.missing")}</Alert>;
  }
  // only for an archive this page could never load. Once loaded, a 404 is left to the browser: it shows the
  // same message, and with unsaved changes also lists them for copying (edit-archive-metadata design D16);
  // replacing the whole page here would drop that list
  if (error instanceof ApiError && error.status === 404 && !archive.data) {
    return (
      <Alert severity="warning">
        {t("archive.notOpen")}{" "}
        <Link component={RouterLink} to="/">
          {t("inspect.backToStart")}
        </Link>
      </Alert>
    );
  }
  return (
    // fills the page below the app bar (height 0 + grow: its content does not stretch the page), so the
    // browser fits the window and scrolls inside, as in the desktop app; small windows scroll the page.
    // One white card like the desktop's (archive-browser.fxml): title and text, the browser, and the
    // button section below a grey line (root.css .btn-box)
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        flexGrow: 1,
        height: 0,
        minHeight: 400,
        bgcolor: "background.paper",
      }}
    >
      <Box sx={{ pt: 6, px: { xs: 3, sm: 6.25 } }}>
        <Typography
          component="h1"
          sx={{ fontSize: 22, fontWeight: "bold", lineHeight: 1.3 }}
        >
          {t("inspect.title")}
        </Typography>
        <Typography sx={{ fontSize: 14, color: "text.secondary", mt: "15px" }}>
          {t("inspect.text")}
        </Typography>
      </Box>
      <ArchiveBrowser
        archiveId={archiveId}
        onUnauthorized={onUnauthorized}
        editing
        saveAs={saveAs}
        renderActions={(actions, controls) => (
          <InspectActions
            actions={actions}
            controls={controls}
            current={current}
            // asks with unsaved changes; leaving then closes the archive (D2, D4)
            onClose={() => void navigate("/")}
            onExport={() => setExporting(true)}
            exportBusy={exportBusy}
          />
        )}
      />
      {exporting && (
        <ExportDialog
          archiveId={archiveId}
          choose={() => choose({ mode: "folder" })}
          onBusy={setExportBusy}
          onClose={() => setExporting(false)}
          onSessionLost={onUnauthorized}
        />
      )}
      {chooser}
    </Box>
  );
}
