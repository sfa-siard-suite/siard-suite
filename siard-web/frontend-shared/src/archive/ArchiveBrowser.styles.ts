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

/** The white structure tree, scrolling on its own when it is longer than the card. */
export const TreePane = styled("nav")(({ theme }) => ({
  minWidth: 220,
  alignSelf: "flex-start",
  maxHeight: "100%",
  overflow: "auto",
  border: `1px solid ${theme.palette.border.pane}`,
}));

/** The grey pane showing the selected metadata, table or view. */
export const ContentPane = styled("div")(({ theme }) => ({
  flexGrow: 1,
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
