import { styled } from "@mui/material/styles";

// laid out like the desktop's archive browser: a white card on the grey page, with a white tree
// and a grey content pane whose title is underlined like the desktop's header bar

/** The white card holding the tree and the content pane. */
export const BrowserCard = styled("div")(({ theme }) => ({
  display: "flex",
  gap: theme.spacing(3),
  alignItems: "stretch",
  // fills its host's height when the host is a flex column (the local app's archive page)
  flex: 1,
  minHeight: 0,
  backgroundColor: theme.palette.background.paper,
  padding: theme.spacing(3),
}));

/**
 * The white structure tree. Like the desktop's (`prefWidth="365"`, `vgrow="ALWAYS"`), its frame keeps
 * its width and is as tall as the content pane, whatever is expanded; a longer or wider tree scrolls
 * inside it. In a window narrower than both panes' 365 pixels, the two shrink evenly, as the desktop's
 * HBox shrinks its children.
 */
export const TreePane = styled("nav")(({ theme }) => ({
  flex: "0 1 365px",
  minWidth: 0,
  overflow: "auto",
  border: `1px solid ${theme.palette.border.pane}`,
}));

/** The grey pane showing the selected metadata, table or view; a region named "Content". */
export const ContentPane = styled("section")(({ theme }) => ({
  // starts at the tree's width, so a narrow window shrinks both evenly; it takes all extra width
  flex: "1 1 365px",
  minWidth: 0,
  // like the desktop's content pane: content larger than the pane scrolls inside it
  overflow: "auto",
  // a column, so a table's grid can take the height left below its title and search
  display: "flex",
  flexDirection: "column",
  backgroundColor: theme.palette.background.default,
  // the side padding is what PaneTitle's negative margins span
  padding: theme.spacing(2, 3, 3),
}));
