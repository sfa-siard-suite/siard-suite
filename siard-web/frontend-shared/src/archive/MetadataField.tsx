import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import type { ReactNode } from "react";

/** The framed value of a metadata field, like the desktop's read-only form fields. */
const Value = styled("dd")(({ theme }) => ({
  ...theme.typography.body2,
  margin: 0,
  minHeight: 30,
  padding: theme.spacing(0.5, 1.25),
  display: "flex",
  alignItems: "center",
  border: `1px solid ${theme.palette.border.field}`,
  backgroundColor: theme.palette.background.paper,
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

/**
 * One read-only field of a metadata form: a small label above the framed value. Renders a
 * `<dt>`/`<dd>` pair, so it belongs in a {@link MetadataFieldGroup}.
 */
export function MetadataField({
  label,
  value,
  code = false,
}: {
  label: string;
  value: string;
  /** Shows the value as code: monospaced, on several lines. */
  code?: boolean;
}) {
  return (
    <div>
      <Typography
        component="dt"
        variant="caption"
        color="text.secondary"
        sx={{ display: "block", mb: 0.25 }}
      >
        {label}
      </Typography>
      {code ? <CodeValue>{value}</CodeValue> : <Value>{value}</Value>}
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
