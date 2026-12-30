import {
  type ReactNode,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import TextField, { type TextFieldProps } from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { isMandatory as isMandatoryAt } from "@siard-web/shared";
import { ApiError, fetchClient, isUnauthorized } from "../api/client";
import { ARCHIVE_RUN_RUNNING } from "../api/events";
import type { components } from "../api/schema";
import { useFileChooser } from "../files/useFileChooser";
import { useMetadataDraft } from "../wizard/MetadataDraftContext";
import { usePrimaryAction } from "../wizard/WizardActionsContext";

type Archive = components["schemas"]["ArchiveDto"];
type ArchiveRunRequest = components["schemas"]["ArchiveRunRequest"];

const LOB_FOLDER_EXISTS = "urn:siard-suite:lob-folder-exists";

/** Why a start was refused, by the problem's type (add-archive-run design D1). */
const REFUSALS = {
  [ARCHIVE_RUN_RUNNING]: "archiveRun.start.running",
  "urn:siard-suite:target-open": "archiveRun.start.targetOpen",
  "urn:siard-suite:target-not-writable": "fileChooser.error.notWritable",
  "urn:siard-suite:lob-folder-not-writable":
    "archiveRun.start.lobFolderNotWritable",
} as const;

function refusalKey(error: unknown) {
  const type = error instanceof ApiError ? error.problem.type : undefined;
  return type !== undefined && type in REFUSALS
    ? REFUSALS[type as keyof typeof REFUSALS]
    : "archiveRun.start.failed";
}

/** The editable text fields; the database name is read-only and always set. */
const TEXT_KEYS = [
  "description",
  "dataOwner",
  "dataOriginTimespan",
  "archiver",
  "archiverContact",
] as const;

type TextKey = (typeof TEXT_KEYS)[number];

/** As in metadata editing, where "" is the path of the database. */
function isMandatory(key: TextKey) {
  return isMandatoryAt("", key);
}

/** The preview archive's value; siard-api writes `(...)` for a missing mandatory one. */
function loadedValue(archive: Archive, key: TextKey) {
  const value = archive[key] ?? "";
  return isMandatory(key) && value === "(...)" ? "" : value;
}

function isBlank(value: string) {
  return value.trim() === "";
}

/** `<database name>.siard`, without the characters Windows, macOS or Linux refuse in a file name. */
function suggestedFileName(dbName: string) {
  return `${dbName.replace(/[\\/:*?"<>|]/g, "_")}.siard`;
}

/**
 * The metadata step's form (add-archive-metadata-step design D5 to D8). Its entered values are the
 * wizard's draft. Both actions ask for the target file, start a run with these values and open its page
 * (add-archive-run design D1, D7).
 */
export default function ArchiveMetadataForm({
  previewId,
  archive,
  onLost,
}: {
  previewId: string;
  archive: Archive;
  /** The start was refused because the session is missing or the preview was closed. */
  onLost: (reason: "session" | "gone") => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // the connection form's values, handed on for the way back
  const { state: formState } = useLocation();
  const { draft, change } = useMetadataDraft(previewId);
  const { choose, chooser } = useFileChooser();
  // the mandatory fields the user left empty: an untouched form shows no errors
  const [leftEmpty, setLeftEmpty] = useState<ReadonlySet<TextKey>>(new Set());

  const dbName = archive.dbName ?? "";
  const valueOf = (key: TextKey) => draft[key] ?? loadedValue(archive, key);

  // a start that is not answered yet
  const [starting, setStarting] = useState(false);
  const [refusal, setRefusal] = useState<ReturnType<typeof refusalKey> | null>(
    null,
  );
  // refused until the user agrees to replace the folder
  const [replacing, setReplacing] = useState<{
    request: ArchiveRunRequest;
    folder: string;
  } | null>(null);

  const start = async (request: ArchiveRunRequest) => {
    setStarting(true);
    try {
      const { data } = await fetchClient.POST("/api/archive-runs", {
        body: request,
      });
      if (!data) {
        throw new Error("the start answered without a run id");
      }
      void navigate(`/archive/run/${encodeURIComponent(data.runId)}`, {
        state: formState,
      });
    } catch (error) {
      if (isUnauthorized(error)) {
        onLost("session");
      } else if (error instanceof ApiError && error.status === 404) {
        onLost("gone");
      } else if (
        error instanceof ApiError &&
        error.problem.type === LOB_FOLDER_EXISTS
      ) {
        setReplacing({ request, folder: error.problem.detail ?? "" });
      } else {
        setRefusal(refusalKey(error));
      }
    } finally {
      setStarting(false);
    }
  };

  const chooseTarget = async (kind: ArchiveRunRequest["kind"]) => {
    setRefusal(null);
    const path = await choose({
      mode: "save",
      extension: ".siard",
      initialName: suggestedFileName(dbName),
    });
    if (path === null) {
      return;
    }
    await start({
      previewId,
      kind,
      path,
      metadata: {
        description: draft.description,
        dataOwner: valueOf("dataOwner"),
        dataOriginTimespan: valueOf("dataOriginTimespan"),
        archiver: draft.archiver,
        archiverContact: draft.archiverContact,
      },
      storeLobsExternally: draft.lobFolder !== undefined,
      lobParentFolder: draft.lobFolder ?? undefined,
      viewsAsTables: draft.viewsAsTables ?? false,
    });
  };
  // stable for the action bar, which registers the actions again whenever one of them changes
  const latestChooseTarget = useRef(chooseTarget);
  // with the page, not after it: a click right after a change must not send the value from before
  useLayoutEffect(() => {
    latestChooseTarget.current = chooseTarget;
  });
  const archiveDatabase = useCallback(
    () => void latestChooseTarget.current("full"),
    [],
  );
  const saveMetadataOnly = useCallback(
    () => void latestChooseTarget.current("metadata"),
    [],
  );
  const disabledReason = TEXT_KEYS.some(
    (key) => isMandatory(key) && isBlank(valueOf(key)),
  )
    ? t("archive.edit.fillMandatory")
    : undefined;
  usePrimaryAction({
    label: t("archiveMetadata.archiveDatabase"),
    onClick: archiveDatabase,
    disabled: starting,
    disabledReason,
    secondary: {
      label: t("archiveMetadata.saveMetadataOnly"),
      onClick: saveMetadataOnly,
      disabled: starting,
      disabledReason,
    },
  });

  const chooseLobFolder = async () => {
    const folder = await choose({ mode: "folder" });
    if (folder !== null) {
      change("lobFolder", folder);
    }
  };

  const textField = (
    key: TextKey,
    props?: { multiline?: boolean; helperText?: string },
  ) => {
    const mandatory = isMandatory(key);
    const label = t(`archiveMetadata.${key}`);
    const value = valueOf(key);
    const missing = leftEmpty.has(key) && isBlank(value);
    return (
      <Field
        label={mandatory ? label : t("archiveMetadata.optional", { label })}
        value={value}
        required={mandatory}
        error={missing}
        helperText={missing ? t("archive.edit.mandatory") : undefined}
        onChange={(event) => {
          const next = event.target.value;
          change(key, next === loadedValue(archive, key) ? undefined : next);
        }}
        onBlur={() => {
          if (mandatory) {
            setLeftEmpty((current) => {
              const next = new Set(current);
              if (isBlank(value)) {
                next.add(key);
              } else {
                next.delete(key);
              }
              return next;
            });
          }
        }}
        {...props}
      />
    );
  };

  return (
    <Box
      sx={{
        display: "grid",
        columnGap: 2,
        rowGap: 4,
        gridTemplateColumns: {
          xs: "minmax(0, 1fr)",
          sm: "repeat(2, minmax(0, 1fr))",
        },
        alignItems: "start",
      }}
    >
      <Group title={t("archiveMetadata.database")}>
        <Field label={t("archiveMetadata.dbName")} value={dbName} readOnly />
        {textField("description", { multiline: true })}
        {textField("dataOwner")}
        {textField("dataOriginTimespan")}
      </Group>
      <Group title={t("archiveMetadata.contact")}>
        {textField("archiver")}
        {textField("archiverContact", {
          multiline: true,
          helperText: t("archiveMetadata.contactHint"),
        })}
      </Group>
      <Group
        title={t("archiveMetadata.options")}
        note={t("archiveMetadata.optionsScope", {
          archive: t("archiveMetadata.archiveDatabase"),
          save: t("archiveMetadata.saveMetadataOnly"),
        })}
        wide
      >
        <LobFolder
          folder={draft.lobFolder}
          onChoose={() => void chooseLobFolder()}
          onChange={(folder) => change("lobFolder", folder)}
        />
        <FormControlLabel
          control={
            <Checkbox
              checked={draft.viewsAsTables ?? false}
              onChange={(event) =>
                change("viewsAsTables", event.target.checked || undefined)
              }
            />
          }
          label={t("archiveMetadata.viewsAsTables")}
          sx={{ justifySelf: "start" }}
        />
      </Group>
      {refusal && (
        // at the end of the form, next to the buttons
        <Alert severity="error" sx={{ gridColumn: "1 / -1" }}>
          {t(refusal)}
        </Alert>
      )}
      {chooser}
      {replacing && (
        <ReplaceLobFolderDialog
          folder={replacing.folder}
          onCancel={() => setReplacing(null)}
          onReplace={() => {
            setReplacing(null);
            void start({ ...replacing.request, replaceLobFolder: true });
          }}
        />
      )}
    </Box>
  );
}

/** Asks before an existing folder for large objects is replaced (add-archive-run design D7). */
function ReplaceLobFolderDialog({
  folder,
  onCancel,
  onReplace,
}: {
  folder: string;
  onCancel: () => void;
  onReplace: () => void;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const textId = useId();
  return (
    <Dialog
      open
      onClose={onCancel}
      aria-labelledby={titleId}
      aria-describedby={textId}
    >
      <DialogTitle id={titleId}>{t("archiveRun.replace.title")}</DialogTitle>
      <DialogContent>
        <DialogContentText id={textId} sx={{ overflowWrap: "anywhere" }}>
          {t("archiveRun.replace.text", { path: folder })}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>{t("button.cancel")}</Button>
        <Button onClick={onReplace}>{t("archiveRun.replace.confirm")}</Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * Large objects in a folder of their own: next to the archive file, unless the user chooses another
 * one. Unchecking forgets a chosen folder (design D7).
 */
function LobFolder({
  folder,
  onChoose,
  onChange,
}: {
  /** Undefined: in the archive file; null: next to it. */
  folder: string | null | undefined;
  onChoose: () => void;
  onChange: (folder: null | undefined) => void;
}) {
  const { t } = useTranslation();
  const placeId = useId();
  const hintId = useId();
  const chooseButton = useRef<HTMLButtonElement>(null);
  return (
    <div>
      <FormControlLabel
        control={
          <Checkbox
            checked={folder !== undefined}
            onChange={(event) =>
              onChange(event.target.checked ? null : undefined)
            }
            slotProps={{
              input: {
                "aria-describedby":
                  folder === undefined ? placeId : `${placeId} ${hintId}`,
              },
            }}
          />
        }
        label={t("archiveMetadata.storeLobsExternally")}
      />
      {/* starts below the checkbox's label */}
      <Box sx={{ pl: "31px" }}>
        {folder === undefined ? (
          <Typography id={placeId} variant="caption" color="textSecondary">
            {t("archiveMetadata.lobFolderHint")}
          </Typography>
        ) : (
          <>
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                columnGap: 2,
                rowGap: 1,
              }}
            >
              <Typography
                id={placeId}
                sx={{ minWidth: 0, overflowWrap: "anywhere" }}
              >
                {folder ?? t("archiveMetadata.lobFolderNextToArchive")}
              </Typography>
              <Button
                ref={chooseButton}
                variant="outlined"
                size="small"
                onClick={onChoose}
              >
                {folder === null
                  ? t("archiveMetadata.chooseOtherFolder")
                  : t("archiveMetadata.changeFolder")}
              </Button>
              {folder !== null && (
                <Button
                  variant="outlined"
                  size="small"
                  onClick={() => {
                    // this button disappears, so the focus goes to the one that stays
                    chooseButton.current?.focus();
                    onChange(null);
                  }}
                >
                  {t("archiveMetadata.nextToArchive")}
                </Button>
              )}
            </Box>
            <Box
              sx={{
                display: "flex",
                gap: 1,
                mt: 1,
                color: "text.secondary",
              }}
            >
              <InfoOutlinedIcon fontSize="small" />
              <Typography id={hintId} variant="body2">
                {folder === null
                  ? t("archiveMetadata.lobFolderMoveHint")
                  : `${t("archiveMetadata.lobFolderCreatedThere")} ${t("archiveMetadata.lobFolderPathHint")}`}
              </Typography>
            </Box>
          </>
        )}
      </Box>
    </div>
  );
}

function Group({
  title,
  note,
  wide = false,
  children,
}: {
  title: string;
  /** A line right below the title. */
  note?: string;
  /** Spans both columns. */
  wide?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <Box
      component="section"
      aria-labelledby={id}
      sx={{
        display: "grid",
        gap: 2,
        gridTemplateColumns: "minmax(0, 1fr)",
        gridColumn: wide ? "1 / -1" : undefined,
      }}
    >
      <div>
        <Typography id={id} component="h2" variant="h6">
          {title}
        </Typography>
        {note && (
          <Typography variant="body2" color="textSecondary">
            {note}
          </Typography>
        )}
      </div>
      {children}
    </Box>
  );
}

/**
 * A text field in the colours of metadata editing: a read-only one has the light background, an
 * editable one a white one, set here because the page itself is light (design D6).
 */
function Field({
  readOnly = false,
  ...props
}: Omit<TextFieldProps, "sx"> & { readOnly?: boolean }) {
  return (
    <TextField
      fullWidth
      autoComplete="off"
      {...(readOnly && { slotProps: { htmlInput: { readOnly: true } } })}
      {...props}
      sx={{
        "& .MuiOutlinedInput-root": {
          bgcolor: readOnly ? "background.default" : "background.paper",
        },
        "& .MuiOutlinedInput-notchedOutline": { borderColor: "border.field" },
      }}
    />
  );
}
