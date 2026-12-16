import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Route, Routes, useLocation, useParams } from "react-router";
import { coreApi } from "../api/core";
import {
  type Failure,
  failureOf,
  ReportErrorContext,
  useReportError,
} from "./errors";
import { BrowserCard, ContentPane, TreePane } from "./ArchiveBrowser.styles";
import { ArchiveMetadataView } from "./ArchiveMetadataView";
import { ColumnView } from "./ColumnViews";
import {
  ArchiveEditor,
  type DraftControls,
  type SaveAsTarget,
} from "./editing/ArchiveEditor";
import { LostArchive } from "./editing/LostArchive";
import { MetadataSearchDialog } from "./MetadataSearchDialog";
import { PaneActionsContext } from "./PaneTitle";
import { PrivilegesView, RolesView, UsersView } from "./AccessListView";
import { ParameterView, RoutinesView, RoutineView } from "./RoutineViews";
import { SchemasView, SchemaView } from "./SchemaView";
import { StructureTree } from "./StructureTree";
import { RecordsView, TablesView, TableView } from "./TableViews";
import { AttributeView, TypesView, TypeView } from "./TypeViews";
import { ViewsView, ViewView } from "./ViewViews";

export interface ArchiveBrowserProps {
  /** The id the app received when it registered the archive. */
  archiveId: string;
  /** Called when the API answers 401: the host app's session is gone. */
  onUnauthorized: () => void;
  /**
   * Makes the editable metadata fields text inputs, for an archive whose format allows it (design D1 of
   * edit-archive-metadata). Without it the views are read-only.
   */
  editing?: boolean;
  /** How the host saves to another file; without it there is no Save as. */
  saveAs?: SaveAsTarget;
  /**
   * Renders the host's button row below the browser: `actions` holds the changed-fields count and Discard,
   * Save as and Save while there are changes, else null; `controls` are for the host's own dialogs (design D13).
   */
  renderActions?: (actions: ReactNode, controls: DraftControls) => ReactNode;
  /**
   * For an archive with metadata but no table data, e.g. a database preview: table pages list the
   * columns instead of rows, and the tables overview has no rows column.
   */
  structureOnly?: boolean;
}

/**
 * Browse views of one open archive (archive design D11). The app mounts it under its own route,
 * e.g. `archives/:archiveId/*`; the routes below are relative to that mount point, so the position
 * in the archive lives in the URL. The app provides the router, the QueryClientProvider and the
 * shared theme (its colours, e.g. `palette.border`).
 */
export function ArchiveBrowser(props: ArchiveBrowserProps) {
  // each archive starts fresh: one draft per archive (edit-archive-metadata design D2), and no failure of the
  // previous one, e.g. after Save as (edit-metadata-page-navigation design D10)
  return <ArchiveBrowserOf key={props.archiveId} {...props} />;
}

function ArchiveBrowserOf({
  archiveId,
  onUnauthorized,
  editing = false,
  saveAs,
  renderActions,
  structureOnly = false,
}: ArchiveBrowserProps) {
  const mountPath = useMountPath();
  const [failure, setFailure] = useState<Failure | null>(null);
  // a lost session or a closed archive outranks a plain load error
  const report = useCallback((error: unknown) => {
    const next = failureOf(error);
    setFailure((current) => (current && current !== "load" ? current : next));
  }, []);
  useEffect(() => {
    if (failure === "unauthorized") {
      onUnauthorized();
    }
  }, [failure, onUnauthorized]);

  return (
    <ReportErrorContext.Provider value={report}>
      <ArchiveEditor
        archiveId={archiveId}
        enabled={editing && !failure}
        gone={failure === "notOpen"}
        mountPath={mountPath}
        saveAs={saveAs}
        renderActions={renderActions}
      >
        {(lost) => {
          // a draft's texts outrank the plain "no longer open" message (design D16)
          if (lost) {
            return <LostArchive kind={lost.kind} changes={lost.changes} />;
          }
          if (failure) {
            return <FailureMessage failure={failure} />;
          }
          return (
            <Browser
              archiveId={archiveId}
              mountPath={mountPath}
              editing={editing}
              structureOnly={structureOnly}
            />
          );
        }}
      </ArchiveEditor>
    </ReportErrorContext.Provider>
  );
}

/** Replaces all content, so no rows of an archive that is gone remain visible. */
function FailureMessage({ failure }: { failure: Failure }) {
  const { t } = useTranslation();
  switch (failure) {
    case "notOpen":
      return <Alert severity="warning">{t("archive.notOpen")}</Alert>;
    case "load":
      return <Alert severity="error">{t("archive.contentLoadError")}</Alert>;
    default:
      // the host app handles the lost session (onUnauthorized)
      return null;
  }
}

/**
 * The browser's mount point as an absolute path ending in "/", e.g. `/archives/a1/`: the current path without
 * the part below the mount point (the splat). Links relative to the current page would be appended to it.
 */
function useMountPath() {
  const { pathname } = useLocation();
  const below = useParams()["*"] ?? "";
  const mount = below
    ? pathname.slice(0, pathname.length - below.length)
    : pathname;
  return mount.endsWith("/") ? mount : `${mount}/`;
}

function Browser({
  archiveId,
  mountPath,
  editing,
  structureOnly,
}: {
  archiveId: string;
  mountPath: string;
  editing: boolean;
  structureOnly: boolean;
}) {
  const { t } = useTranslation();
  const archive = coreApi.useQuery("get", "/api/archives/{archiveId}", {
    params: { path: { archiveId } },
  });
  useReportError(archive.error);
  const fileName = archive.data?.fileName;
  const [searching, setSearching] = useState(false);
  return (
    <>
      {editing && archive.data?.formatEditable === false && (
        // above the tree and the content: it is about the whole archive, not the page shown
        <Alert severity="info" sx={{ mx: 3, mt: 3 }}>
          {t("archive.edit.siard10")}
        </Alert>
      )}
      <BrowserCard>
        <TreePane aria-label={fileName}>
          {fileName && (
            // the tree's title, the file name (D7 of edit-metadata-page-navigation). Not a heading, so it does
            // not look like the content pane's title; long names wrap like the tree's entries
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ px: 2, pt: 1.5, overflowWrap: "anywhere" }}
            >
              {fileName}
            </Typography>
          )}
          <StructureTree
            structureOnly={structureOnly}
            mountPath={mountPath}
            archiveId={archiveId}
            archive={archive.data}
          />
        </TreePane>
        <ContentPane aria-label={t("archive.content")}>
          {searching && (
            <MetadataSearchDialog
              archiveId={archiveId}
              mountPath={mountPath}
              onClose={() => setSearching(false)}
            />
          )}
          {/* at the right of every page title, like the desktop's metadata search button (design D7) */}
          <PaneActionsContext.Provider
            value={
              <Button
                variant="contained"
                size="small"
                onClick={() => setSearching(true)}
              >
                {t("archive.metadataSearch.open")}
              </Button>
            }
          >
            <Routes>
              <Route
                index
                element={<ArchiveMetadataView archiveId={archiveId} />}
              />
              <Route
                path="schemas"
                element={<SchemasView archiveId={archiveId} />}
              />
              <Route
                path="schemas/:s"
                element={<SchemaView archiveId={archiveId} />}
              />
              <Route
                path="schemas/:s/tables"
                element={
                  <TablesView
                    archiveId={archiveId}
                    structureOnly={structureOnly}
                  />
                }
              />
              <Route
                path="schemas/:s/views"
                element={<ViewsView archiveId={archiveId} />}
              />
              {/* the "Columns (n)" node shows its table's page, as in the desktop */}
              {["schemas/:s/tables/:t", "schemas/:s/tables/:t/columns"].map(
                (path) => (
                  <Route
                    key={path}
                    path={path}
                    element={
                      <TableView
                        archiveId={archiveId}
                        structureOnly={structureOnly}
                      />
                    }
                  />
                ),
              )}
              {/* a preview has no records to page through */}
              {!structureOnly && (
                <Route
                  path="schemas/:s/tables/:t/records"
                  element={<RecordsView archiveId={archiveId} />}
                />
              )}
              {/* the "Columns (n)" node shows its view's page, as in the desktop */}
              {["schemas/:s/views/:v", "schemas/:s/views/:v/columns"].map(
                (path) => (
                  <Route
                    key={path}
                    path={path}
                    element={<ViewView archiveId={archiveId} />}
                  />
                ),
              )}
              {[
                "schemas/:s/tables/:t/columns/:c",
                "schemas/:s/views/:v/columns/:c",
              ].map((path) => (
                <Route
                  key={path}
                  path={path}
                  element={<ColumnView archiveId={archiveId} />}
                />
              ))}
              <Route
                path="schemas/:s/types"
                element={<TypesView archiveId={archiveId} />}
              />
              {/* the "Attributes (n)" node shows its type's page */}
              {["schemas/:s/types/:t", "schemas/:s/types/:t/attributes"].map(
                (path) => (
                  <Route
                    key={path}
                    path={path}
                    element={<TypeView archiveId={archiveId} />}
                  />
                ),
              )}
              <Route
                path="schemas/:s/types/:t/attributes/:a"
                element={<AttributeView archiveId={archiveId} />}
              />
              <Route
                path="schemas/:s/routines"
                element={<RoutinesView archiveId={archiveId} />}
              />
              {/* the "Parameters (n)" node shows its routine's page, as in the desktop */}
              {[
                "schemas/:s/routines/:r",
                "schemas/:s/routines/:r/parameters",
              ].map((path) => (
                <Route
                  key={path}
                  path={path}
                  element={<RoutineView archiveId={archiveId} />}
                />
              ))}
              <Route
                path="schemas/:s/routines/:r/parameters/:p"
                element={<ParameterView archiveId={archiveId} />}
              />
              <Route
                path="users"
                element={<UsersView archiveId={archiveId} />}
              />
              <Route
                path="roles"
                element={<RolesView archiveId={archiveId} />}
              />
              <Route
                path="privileges"
                element={<PrivilegesView archiveId={archiveId} />}
              />
            </Routes>
          </PaneActionsContext.Provider>
        </ContentPane>
      </BrowserCard>
    </>
  );
}
