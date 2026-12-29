import { createTheme } from "@mui/material/styles";
import "./fonts.css";

declare module "@mui/material/styles" {
  interface Palette {
    border: { pane: string; field: string };
  }
  interface PaletteOptions {
    border?: { pane: string; field: string };
  }
}

// colours and font of the desktop app (siard-suite-app root.css), to keep today's look
export const theme = createTheme({
  palette: {
    primary: { main: "#323f4b" },
    text: { primary: "#1e2731", secondary: "#52606d" },
    background: { default: "#f5f7fa" },
    // pane: the archive browser's tree and header bar; field: the frame of a metadata value
    border: { pane: "#e4e7eb", field: "#b0afaf" },
  },
  typography: {
    fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
  },
});

/** Size of the buttons in a page's bottom button row, as in the desktop; other buttons are smaller. */
export const ACTION_BUTTON_SIZE = { minWidth: 148, minHeight: 42 };
