import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { createContext, type ReactNode, useContext } from "react";

/**
 * What the browser shows at the right of every page title, like the desktop's header row with its search buttons:
 * the metadata search (design D7 of add-metadata-search).
 */
export const PaneActionsContext = createContext<ReactNode>(null);

/**
 * The title of the browser's content pane, underlined across the pane like the desktop's header
 * bar. Its negative side margins match the pane's side padding (3). A detail page passes its
 * `kind` ("Table", "Type", ...), shown as a caption above the name inside the heading, so the
 * heading reads e.g. "Table TSIMPLE". The browser's actions (`PaneActionsContext`) sit at its right in the same
 * row, outside the heading; in a narrow pane they wrap below it.
 */
export function PaneTitle({
  kind,
  children,
}: {
  kind?: string;
  children: ReactNode;
}) {
  const actions = useContext(PaneActionsContext);
  return (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        columnGap: 2,
        rowGap: 1,
        mx: -3,
        px: 3,
        pb: 1.25,
        mb: 3,
        borderBottom: 2,
        borderColor: "border.pane",
      }}
    >
      <Typography
        variant="h6"
        component="h2"
        sx={{ flex: "1 1 auto", minWidth: 0, overflowWrap: "anywhere" }}
      >
        {kind && (
          <>
            <Typography
              component="span"
              variant="overline"
              sx={{
                display: "block",
                lineHeight: 1.5,
                color: "text.secondary",
              }}
            >
              {kind}
            </Typography>{" "}
          </>
        )}
        {children}
      </Typography>
      {actions}
    </Box>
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
