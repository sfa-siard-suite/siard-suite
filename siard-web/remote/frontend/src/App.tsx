import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import { Route, Routes } from "react-router";
import { theme } from "@siard-web/shared";
import StartView from "./views/StartView";

export default function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Routes>
        <Route index element={<StartView />} />
      </Routes>
    </ThemeProvider>
  );
}
