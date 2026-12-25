import { type ReactNode, useCallback, useId, useRef, useState } from "react";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import TextField, { type TextFieldProps } from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useTranslation } from "react-i18next";
import { isMandatory as isMandatoryAt } from "@siard-web/shared";
import type { components } from "../api/schema";
import { useFileChooser } from "../files/useFileChooser";
import { useMetadataDraft } from "../wizard/MetadataDraftContext";
import { usePrimaryAction } from "../wizard/WizardActionsContext";

type Archive = components["schemas"]["ArchiveDto"];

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
 * wizard's draft. Both actions only ask for the target file; the follow-up change adds the writing.
 */
export default function ArchiveMetadataForm({
  previewId,
  archive,
}: {
  previewId: string;
  archive: Archive;
}) {
  const { t } = useTranslation();
  const { draft, change } = useMetadataDraft(previewId);
  const { choose, chooser } = useFileChooser();
  // the mandatory fields the user left empty: an untouched form shows no errors
  const [leftEmpty, setLeftEmpty] = useState<ReadonlySet<TextKey>>(new Set());

  const dbName = archive.dbName ?? "";
  const valueOf = (key: TextKey) => draft[key] ?? loadedValue(archive, key);

  const chooseTarget = useCallback(() => {
    // the chosen file is not used until the follow-up change (design D8)
    void choose({
      mode: "save",
      extension: ".siard",
      initialName: suggestedFileName(dbName),
    });
  }, [choose, dbName]);
  const disabledReason = TEXT_KEYS.some(
    (key) => isMandatory(key) && isBlank(valueOf(key)),
  )
    ? t("archive.edit.fillMandatory")
    : undefined;
  usePrimaryAction({
    label: t("archiveMetadata.archiveDatabase"),
    onClick: chooseTarget,
    disabled: false,
    disabledReason,
    secondary: {
      label: t("archiveMetadata.saveMetadataOnly"),
      onClick: chooseTarget,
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
      {chooser}
    </Box>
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
                  : t("archiveMetadata.lobFolderPathHint")}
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
