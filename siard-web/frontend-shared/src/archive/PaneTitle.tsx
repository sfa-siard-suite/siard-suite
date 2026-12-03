import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";

/**
 * The title of the browser's content pane, underlined across the pane like the desktop's header
 * bar. Its negative side margins match the pane's side padding (3). A detail page passes its
 * `kind` ("Table", "Type", ...), shown as a caption above the name inside the heading, so the
 * heading reads e.g. "Table TSIMPLE".
 */
export function PaneTitle({
  kind,
  children,
}: {
  kind?: string;
  children: ReactNode;
}) {
  return (
    <Typography
      variant="h6"
      component="h2"
      sx={{
        mx: -3,
        px: 3,
        pb: 1.25,
        mb: 3,
        borderBottom: 2,
        borderColor: "border.pane",
      }}
    >
      {kind && (
        <>
          <Typography
            component="span"
            variant="overline"
            sx={{ display: "block", lineHeight: 1.5, color: "text.secondary" }}
          >
            {kind}
          </Typography>{" "}
        </>
      )}
      {children}
    </Typography>
  );
}

/** A heading for a grid below a page's fields, e.g. "Attributes". */
export function SectionTitle({ children }: { children: string }) {
  return (
    <Typography variant="subtitle1" component="h3" sx={{ mt: 4, mb: 1 }}>
      {children}
    </Typography>
  );
}
