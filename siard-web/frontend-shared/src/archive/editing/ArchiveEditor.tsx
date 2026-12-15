import { useQueryClient } from "@tanstack/react-query";
import {
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { ApiError, isUnauthorized } from "../../api/client";
import { coreApi, coreFetchClient } from "../../api/core";
import { ReportErrorContext, useReportError } from "../errors";
import {
  type Change,
  DraftContext,
  type DraftState,
  type EditTarget,
  isMandatory,
  keyOf,
} from "./draft";
import { DraftActions } from "./DraftActions";
import { type Dialog, SaveDialogs } from "./SaveDialogs";

/** The problem types the save flow tells apart (design D5, D6, D10). */
export const ARCHIVE_CHANGED = "urn:siard-suite:archive-changed";
export const ARCHIVE_NOT_REOPENED = "urn:siard-suite:archive-not-reopened";

/** While the draft has changes, the archive is requested this often, so idle eviction keeps it (design D11). */
export const KEEP_ALIVE_MS = 10 * 60 * 1000;

/** The body of a Save as request: what the host sends with the target it chose. */
export interface SaveAsRequest {
  revision: string;
  changes: { path: string; field: string; value: string }[];
  acceptChangedFile: boolean;
}

/**
 * How the host app saves the archive to another file (design D1, D6): it chooses the target, sends the request to
 * its own endpoint and continues with the new archive. The views show the saving, error and explanation dialogs.
 */
export interface SaveAsTarget {
  /** Asks the user for the target, e.g. with a file chooser; null if cancelled. */
  choose: () => Promise<string | null>;
  /** Sends the request; resolves with the new archive's id, or rejects with an ApiError. */
  save: (target: string, request: SaveAsRequest) => Promise<string>;
  /**
   * Called after a successful Save as with the new archive's id. `open` is false when the host started the save to
   * leave the page (`SaveOptions`): it then only takes note of the id, e.g. to close that archive on leaving.
   */
  onSaved: (archiveId: string, options: { open: boolean }) => void;
}

/** How the host starts a save (edit-metadata-page-navigation design D5). */
export interface SaveOptions {
  /** False when the host leaves the page once saved: a Save as then does not show the new archive. Default true. */
  openNewArchive?: boolean;
}

/** Why the archive can no longer be shown after a save (design D16). */
export type Lost = "damaged" | "notOpen";

/** What the host page gets for its own controls, e.g. the leave dialog (design D13; edit-metadata-page-navigation D2, D6). */
export interface DraftControls {
  changedCount: number;
  /** Set when a save lost the archive; nothing can be saved anymore. */
  lost: Lost | null;
  discard: () => void;
  /** Runs Save with its dialogs; true once saved, false without a request while `saveDisabledReason` is set. */
  save: (options?: SaveOptions) => Promise<boolean>;
  /** Runs Save as with its dialogs, if the host provides it; true once saved, false while `saveAsDisabledReason` is set. */
  saveAs?: (options?: SaveOptions) => Promise<boolean>;
  /** Why Save cannot run, as the text for its tooltip; null when it can (edit-metadata-page-navigation D6). */
  saveDisabledReason: string | null;
  /** Why Save as cannot run; null when it can. */
  saveAsDisabledReason: string | null;
}

/**
 * Keeps one draft per open archive (design D2) and runs Save and Save as with their dialogs (D10, D13, D15, D16).
 * `children` gets the lost-archive state; `renderActions` the actions for the host's button row.
 */
export function ArchiveEditor({
  archiveId,
  enabled,
  gone = false,
  mountPath,
  saveAs,
  renderActions,
  children,
}: {
  archiveId: string;
  /** The host enabled editing and the archive can be shown. */
  enabled: boolean;
  /** A request of the archive was answered 404: it is no longer open. */
  gone?: boolean;
  mountPath: string;
  saveAs?: SaveAsTarget;
  renderActions?: (actions: ReactNode, controls: DraftControls) => ReactNode;
  children: (lost: { kind: Lost; changes: Change[] } | null) => ReactNode;
}) {
  const queryClient = useQueryClient();
  // the browser's report function: a lost session replaces its content
  const report = useContext(ReportErrorContext);
  const [lost, setLost] = useState<{ kind: Lost; changes: Change[] } | null>(
    null,
  );
  // a lost archive is not requested again, also not when the window gets the focus (design D16)
  const archive = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}",
    { params: { path: { archiveId } } },
    { enabled: enabled && !lost },
  );
  useReportError(enabled && !lost ? archive.error : null);
  const [changes, setChanges] = useState<Map<string, Change>>(new Map());
  const [dialog, setDialog] = useState<Dialog | null>(null);
  // resolves the promise of the save the host started, once its dialogs end
  const [, setSettle] = useState<{
    resolve: (saved: boolean) => void;
  } | null>(null);

  const list = useMemo(() => [...changes.values()], [changes]);
  // the archive was closed elsewhere while the draft has changes: list them for copying (design D16).
  // Set while rendering, so the plain "no longer open" message never shows in between
  if (gone && !lost && list.length > 0) {
    setLost({ kind: "notOpen", changes: list });
  }
  const editable = enabled && !lost && archive.data?.formatEditable === true;

  // a reload, e.g. when the tab gets the focus again, may bring a newer revision than the draft's values
  // came from; the save must still send the older one, so a change made meanwhile is noticed (design D4)
  const loadedRevision = archive.data?.revision ?? "";
  /** The revision the draft is based on: the oldest of its changes'. */
  const baseRevision = () => list[0]?.revision ?? loadedRevision;

  const set = useCallback(
    (target: EditTarget, label: string, loaded: string, value: string) => {
      setChanges((current) => {
        const next = new Map(current);
        const key = keyOf(target.path, target.field);
        if (value === loaded) {
          next.delete(key);
        } else {
          next.set(key, {
            ...target,
            label,
            loaded,
            value,
            revision: current.get(key)?.revision ?? loadedRevision,
          });
        }
        return next;
      });
    },
    [loadedRevision],
  );
  const draft: DraftState = useMemo(
    () => ({
      editable,
      changes: list,
      get: (path, field) => changes.get(keyOf(path, field)),
      set,
      mountPath,
    }),
    [editable, list, changes, set, mountPath],
  );

  // the archive is requested while there are changes, so its idle eviction does not close it (design D11)
  const dirty = list.length > 0 && !lost;
  useEffect(() => {
    if (!dirty) {
      return undefined;
    }
    const timer = setInterval(() => {
      coreFetchClient
        .GET("/api/archives/{archiveId}", { params: { path: { archiveId } } })
        .catch(report);
    }, KEEP_ALIVE_MS);
    return () => clearInterval(timer);
  }, [dirty, archiveId, report]);

  /** Shows the archive's current content: every request of this archive is made again. */
  const reload = useCallback(
    () =>
      queryClient.invalidateQueries({
        predicate: (query) => {
          const init = query.queryKey[2] as
            { params?: { path?: { archiveId?: string } } } | undefined;
          return init?.params?.path?.archiveId === archiveId;
        },
      }),
    [queryClient, archiveId],
  );

  const { t } = useTranslation();
  // whether a Save as in the running flow shows the new archive; set when the host starts the flow. Passed on
  // explicitly where the flow continues before React renders it (edit-metadata-page-navigation design D5)
  const [openNewArchive, setOpenNewArchive] = useState(true);

  const end = (saved: boolean) => {
    setDialog(null);
    // through the updater: a flow started by controls.saveAs runs in a render from before its resolver was set
    setSettle((current) => {
      current?.resolve(saved);
      return null;
    });
  };

  const discard = () => setChanges(new Map());

  const body = () =>
    list.map(({ path, field, value }) => ({ path, field, value }));

  /** Shows what follows a failed save: the session warning, the conflict dialog or the error dialog. */
  const failed = (error: unknown, onConflict: () => void, target?: string) => {
    if (isUnauthorized(error)) {
      // the browser shows nothing of the archive anymore; the host shows the session warning
      report(error);
      end(false);
      return;
    }
    if (
      error instanceof ApiError &&
      error.status === 409 &&
      error.problem.type === ARCHIVE_CHANGED
    ) {
      onConflict();
      return;
    }
    setDialog({ kind: "error", error, target });
  };

  const sendSave = async () => {
    if (saveDisabledReason) {
      end(false);
      return;
    }
    const revision = baseRevision();
    setDialog({ kind: "saving" });
    try {
      await coreFetchClient.POST("/api/archives/{archiveId}/metadata", {
        params: { path: { archiveId } },
        body: { revision, changes: body() },
      });
    } catch (error) {
      failed(error, () => setDialog({ kind: "conflict" }));
      return;
    }
    // the fields show the saved values before the draft is cleared, so no old value flashes up
    await reload();
    discard();
    end(true);
  };

  const sendSaveAs = async (
    target: string,
    acceptChangedFile: boolean,
    open = openNewArchive,
  ) => {
    if (!saveAs) {
      return;
    }
    if (saveAsDisabledReason) {
      end(false);
      return;
    }
    const revision = baseRevision();
    setDialog({ kind: "saving", copy: true });
    let newId: string;
    try {
      newId = await saveAs.save(target, {
        revision,
        changes: body(),
        acceptChangedFile,
      });
    } catch (error) {
      failed(error, () => setDialog({ kind: "explanation", target }), target);
      return;
    }
    discard();
    end(true);
    saveAs.onSaved(newId, { open });
  };

  const chooseAndSaveAs = async (
    acceptChangedFile: boolean,
    open = openNewArchive,
  ) => {
    if (!saveAs) {
      return;
    }
    if (saveAsDisabledReason) {
      end(false);
      return;
    }
    setDialog(null);
    const target = await saveAs.choose();
    if (target === null) {
      end(false);
      return;
    }
    await sendSaveAs(target, acceptChangedFile, open);
  };

  /** Starts a Save or Save as flow; while `reason` is set it sends nothing and resolves false. */
  const start = (reason: string | null, open: () => void) =>
    reason
      ? Promise.resolve(false)
      : new Promise<boolean>((resolve) => {
          setSettle((current) => {
            current?.resolve(false);
            return { resolve };
          });
          open();
        });

  const blocked = list.some(
    (change) =>
      isMandatory(change.path, change.field) && change.value.trim() === "",
  );
  const data = archive.data;
  // the same reasons for every Save and Save as button: the action bar's, the host's and the dialogs'
  // (edit-metadata-page-navigation design D6)
  const saveAsDisabledReason = blocked ? t("archive.edit.fillMandatory") : null;
  const saveDisabledReason =
    saveAsDisabledReason ??
    (data?.fileWritable === false ? t("archive.edit.notWritable") : null);
  const controls: DraftControls = {
    changedCount: list.length,
    lost: lost?.kind ?? null,
    discard,
    save: (options) => {
      setOpenNewArchive(options?.openNewArchive ?? true);
      return start(saveDisabledReason, () => setDialog({ kind: "overwrite" }));
    },
    saveAs: saveAs
      ? (options) => {
          const open = options?.openNewArchive ?? true;
          setOpenNewArchive(open);
          return start(
            saveAsDisabledReason,
            () => void chooseAndSaveAs(false, open),
          );
        }
      : undefined,
    saveDisabledReason,
    saveAsDisabledReason,
  };
  const actions =
    dirty && editable && data ? (
      <DraftActions
        count={list.length}
        saveDisabledReason={saveDisabledReason}
        saveAsDisabledReason={saveAsDisabledReason}
        onDiscard={discard}
        onSave={() => void controls.save()}
        onSaveAs={controls.saveAs ? () => void controls.saveAs?.() : undefined}
      />
    ) : null;

  return (
    <DraftContext.Provider value={draft}>
      {children(lost)}
      {renderActions?.(actions, controls)}
      <SaveDialogs
        dialog={dialog}
        fileName={data?.fileName ?? ""}
        upgrade={data?.version === "2.1"}
        canSaveAs={saveAs !== undefined}
        onCancel={() => end(false)}
        onOverwrite={() => void sendSave()}
        onSaveAs={() => void chooseAndSaveAs(false)}
        onSaveAsAccepting={() => void chooseAndSaveAs(true)}
        onContinue={(target) => void sendSaveAs(target, true)}
        onDiscardAndReload={() => {
          discard();
          void reload();
          end(false);
        }}
        onErrorClosed={(error) => {
          const kind = lostBy(error);
          if (kind) {
            setLost({ kind, changes: list });
          }
          end(false);
        }}
      />
    </DraftContext.Provider>
  );
}

/** Whether the failed save lost the archive (design D16). */
function lostBy(error: unknown): Lost | null {
  if (!(error instanceof ApiError)) {
    return null;
  }
  if (error.status === 404) {
    return "notOpen";
  }
  return error.problem.type === ARCHIVE_NOT_REOPENED ? "damaged" : null;
}
