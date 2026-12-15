import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import type { TFunction } from "i18next";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../api/client";

/** The problem type of a Save as whose target is another open archive. */
export const TARGET_OPEN = "urn:siard-suite:target-open";

const ARCHIVE_NOT_REOPENED = "urn:siard-suite:archive-not-reopened";

/** The dialog the save flow shows (design D10, D13). */
export type Dialog =
  | { kind: "overwrite" }
  /** `copy`: a Save as, which copies the whole archive file first. */
  | { kind: "saving"; copy?: boolean }
  | { kind: "error"; error: unknown; target?: string }
  | { kind: "conflict" }
  | { kind: "explanation"; target: string };

/**
 * The dialogs of Save and Save as: the overwrite question, "Saving…" turning into the error dialog, the conflict
 * dialog after a refused Save and the explanation dialog after a refused Save as (design D10).
 */
export function SaveDialogs({
  dialog,
  fileName,
  upgrade,
  canSaveAs,
  onCancel,
  onOverwrite,
  onSaveAs,
  onSaveAsAccepting,
  onContinue,
  onDiscardAndReload,
  onErrorClosed,
}: {
  dialog: Dialog | null;
  fileName: string;
  /** The archive is SIARD 2.1 and becomes 2.2 when saved. */
  upgrade: boolean;
  canSaveAs: boolean;
  onCancel: () => void;
  onOverwrite: () => void;
  onSaveAs: () => void;
  /** Save as from the conflict dialog, whose text explains that the changes go onto the current content. */
  onSaveAsAccepting: () => void;
  onContinue: (target: string) => void;
  onDiscardAndReload: () => void;
  onErrorClosed: (error: unknown) => void;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  if (!dialog) {
    return null;
  }
  const discardAndReload = (
    <Button variant="outlined" onClick={onDiscardAndReload}>
      {t("archive.edit.discardAndReload")}
    </Button>
  );
  const cancel = (
    <Button variant="outlined" onClick={onCancel}>
      {t("archive.edit.cancel")}
    </Button>
  );
  switch (dialog.kind) {
    case "overwrite":
      return (
        <Dialog open onClose={onCancel} aria-labelledby={titleId}>
          <DialogTitle id={titleId}>
            {t("archive.edit.overwrite.title", { fileName })}
          </DialogTitle>
          <DialogContent>
            <DialogContentText>
              {t("archive.edit.overwrite.text", { fileName })}
            </DialogContentText>
            {upgrade && (
              <DialogContentText sx={{ mt: 2 }}>
                {t("archive.edit.overwrite.upgrade", { fileName })}
              </DialogContentText>
            )}
          </DialogContent>
          <DialogActions>
            {cancel}
            {canSaveAs && (
              <Button variant="outlined" onClick={onSaveAs}>
                {t("archive.edit.saveAs")}
              </Button>
            )}
            <Button variant="contained" onClick={onOverwrite}>
              {t("archive.edit.overwrite.confirm")}
            </Button>
          </DialogActions>
        </Dialog>
      );
    case "saving":
      // no onClose and no cancel: Escape and the backdrop do not close it (design D13)
      return (
        <Dialog open aria-labelledby={titleId}>
          <DialogTitle id={titleId}>{t("archive.edit.saving")}</DialogTitle>
          <DialogContent>
            {dialog.copy && (
              // a large archive takes minutes: the user should not take the page for frozen and reload it
              <DialogContentText>
                {t("archive.edit.savingCopy")}
              </DialogContentText>
            )}
            <Stack sx={{ alignItems: "center", py: 1 }}>
              <CircularProgress aria-label={t("archive.edit.saving")} />
            </Stack>
          </DialogContent>
        </Dialog>
      );
    case "error":
      return (
        <Dialog
          open
          onClose={() => onErrorClosed(dialog.error)}
          aria-labelledby={titleId}
        >
          <DialogTitle id={titleId}>
            {t("archive.edit.error.title")}
          </DialogTitle>
          <DialogContent>
            {errorMessages(dialog.error, dialog.target, t).map((message) => (
              <DialogContentText key={message} sx={{ mb: 1 }}>
                {message}
              </DialogContentText>
            ))}
          </DialogContent>
          <DialogActions>
            <Button
              variant="contained"
              onClick={() => onErrorClosed(dialog.error)}
            >
              {t("archive.edit.ok")}
            </Button>
          </DialogActions>
        </Dialog>
      );
    case "conflict":
      return (
        <Dialog open onClose={onCancel} aria-labelledby={titleId}>
          <DialogTitle id={titleId}>
            {t("archive.edit.conflict.title")}
          </DialogTitle>
          <DialogContent>
            <DialogContentText>
              {t("archive.edit.conflict.text")}
            </DialogContentText>
            {canSaveAs && (
              <DialogContentText sx={{ mt: 2 }}>
                {t("archive.edit.conflict.saveAs")}
              </DialogContentText>
            )}
          </DialogContent>
          <DialogActions>
            {cancel}
            {discardAndReload}
            {canSaveAs && (
              <Button variant="contained" onClick={onSaveAsAccepting}>
                {t("archive.edit.saveAs")}
              </Button>
            )}
          </DialogActions>
        </Dialog>
      );
    case "explanation":
      return (
        <Dialog open onClose={onCancel} aria-labelledby={titleId}>
          <DialogTitle id={titleId}>
            {t("archive.edit.conflict.title")}
          </DialogTitle>
          <DialogContent>
            <DialogContentText>
              {t("archive.edit.explanation.text")}
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            {cancel}
            {discardAndReload}
            <Button
              variant="contained"
              onClick={() => onContinue(dialog.target)}
            >
              {t("archive.edit.explanation.continue")}
            </Button>
          </DialogActions>
        </Dialog>
      );
  }
}

/** The error dialog's text: what happened, and for a failed write its cause (design D15). */
export function errorMessages(
  error: unknown,
  target: string | undefined,
  t: TFunction,
): string[] {
  if (!(error instanceof ApiError)) {
    return [t("archive.edit.error.unknown")];
  }
  const { type, cause, detail } = error.problem;
  if (error.status === 404) {
    return [t("archive.edit.error.notOpen")];
  }
  if (error.status === 409 && type === TARGET_OPEN) {
    return [t("archive.edit.error.targetOpen", { name: baseName(target) })];
  }
  const messages =
    type === ARCHIVE_NOT_REOPENED ? [t("archive.edit.error.damaged")] : [];
  switch (cause) {
    case "read-only":
    case "in-use":
    case "disk-full":
    case "missing":
      messages.push(t(`archive.edit.error.cause.${cause}`));
      break;
    case "other":
      messages.push(
        t("archive.edit.error.cause.other", { detail: detail ?? "" }),
      );
      break;
    default:
      if (messages.length === 0) {
        messages.push(t("archive.edit.error.unknown"));
      }
  }
  return messages;
}

/** The file name of a path in either separator style. */
function baseName(path: string | undefined) {
  return (path ?? "").split(/[\\/]/).pop() ?? "";
}
