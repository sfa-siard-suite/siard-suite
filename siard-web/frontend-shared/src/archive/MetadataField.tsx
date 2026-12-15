import InputBase from "@mui/material/InputBase";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { type ReactNode, useId } from "react";
import { useTranslation } from "react-i18next";
import { ChangedDot } from "./editing/ChangedDot";
import { type EditTarget, isMandatory, useDraft } from "./editing/draft";

/**
 * The framed value of a read-only metadata field, on the light background of the desktop's read-only form fields
 * (`.rendered-field:readonly`, design D9 of edit-archive-metadata).
 */
const Value = styled("dd")(({ theme }) => ({
  ...theme.typography.body2,
  margin: 0,
  minHeight: 30,
  padding: theme.spacing(0.5, 1.25),
  display: "flex",
  alignItems: "center",
  border: `1px solid ${theme.palette.border.field}`,
  backgroundColor: theme.palette.background.default,
  color: theme.palette.text.primary,
  overflowWrap: "anywhere",
}));

/**
 * The framed value of a code field (a routine's source or body): in full, monospaced, with its
 * line breaks, scrolling when it is wider or longer than the pane allows (design: source and body
 * on several lines; the desktop shows them on one line).
 */
const CodeValue = styled(Value)(({ theme }) => ({
  display: "block",
  fontFamily: "monospace",
  whiteSpace: "pre",
  overflowWrap: "normal",
  overflow: "auto",
  maxHeight: 400,
  padding: theme.spacing(1, 1.25),
}));

/** The fields edited on several lines: descriptions and code (design D9). */
const MULTILINE: readonly string[] = ["description", "query", "body"];

/**
 * One field of a metadata form: a small label above the framed value. Renders a `<dt>`/`<dd>`
 * pair, so it belongs in a {@link MetadataFieldGroup}. With `edit`, the field is a text input
 * while the views are editable (design D9 of edit-archive-metadata); otherwise it is read-only.
 */
export function MetadataField({
  label,
  value,
  code = false,
  edit,
}: {
  label: string;
  value: string;
  /** Shows the value as code: monospaced, on several lines. */
  code?: boolean;
  /** The field's place in the archive, if the user may edit it. */
  edit?: EditTarget;
}) {
  const draft = useDraft();
  if (edit && draft.editable) {
    return (
      <EditableField label={label} loaded={value} code={code} target={edit} />
    );
  }
  return (
    <div>
      <Label>{label}</Label>
      {code ? <CodeValue>{value}</CodeValue> : <Value>{value}</Value>}
    </div>
  );
}

function Label({
  children,
  changed = false,
}: {
  children: string;
  changed?: boolean;
}) {
  return (
    <Typography
      component="dt"
      variant="caption"
      color="text.secondary"
      sx={{ display: "block", mb: 0.25 }}
    >
      {children}
      {changed && <ChangedDot />}
    </Typography>
  );
}

/** A white text input with the field border; a changed one has a 2 px accent border. */
function EditableField({
  label,
  loaded,
  code,
  target,
}: {
  label: string;
  loaded: string;
  code: boolean;
  target: EditTarget;
}) {
  const { t } = useTranslation();
  const draft = useDraft();
  const id = useId();
  const change = draft.get(target.path, target.field);
  const value = change?.value ?? loaded;
  const mandatory = isMandatory(target.path, target.field);
  const missing = mandatory && value.trim() === "";
  const shownLabel = mandatory ? `${label} *` : label;
  return (
    <div>
      <Label changed={change !== undefined}>{shownLabel}</Label>
      <Typography component="dd" sx={{ m: 0 }}>
        <InputBase
          value={value}
          onChange={(event) =>
            draft.set(target, label, loaded, event.target.value)
          }
          multiline={MULTILINE.includes(target.field)}
          fullWidth
          inputProps={{
            // the label without the "changed" dot
            "aria-label": shownLabel,
            "aria-invalid": missing || undefined,
            "aria-describedby": missing ? `${id}-error` : undefined,
          }}
          sx={(theme) => ({
            ...theme.typography.body2,
            minHeight: 30,
            px: 1.25,
            py: 0.5,
            bgcolor: "background.paper",
            color: "text.primary",
            // a changed field's thicker border, without moving the text
            border: change
              ? `2px solid ${theme.palette.primary.main}`
              : `1px solid ${theme.palette.border.field}`,
            m: change ? 0 : "1px",
            ...(code && {
              fontFamily: "monospace",
              "& textarea": { whiteSpace: "pre", overflowX: "auto" },
              maxHeight: 400,
              overflow: "auto",
            }),
          })}
        />
        {missing && (
          <Typography
            id={`${id}-error`}
            variant="caption"
            color="error"
            sx={{ display: "block", mt: 0.25 }}
          >
            {t("archive.edit.mandatory")}
          </Typography>
        )}
      </Typography>
    </div>
  );
}

/** A group of {@link MetadataField}s as a description list, spaced like the desktop's form. */
export function MetadataFieldGroup({ children }: { children: ReactNode }) {
  return (
    <Stack component="dl" spacing={1.25} sx={{ m: 0 }}>
      {children}
    </Stack>
  );
}
