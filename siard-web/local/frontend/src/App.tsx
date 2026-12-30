import AppBar from "@mui/material/AppBar";
import Container from "@mui/material/Container";
import CssBaseline from "@mui/material/CssBaseline";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import { ThemeProvider } from "@mui/material/styles";
import { useState } from "react";
import {
  createRoutesFromElements,
  Link,
  Outlet,
  Route,
  useMatch,
} from "react-router";
import { CurrentArchiveRunContext, useAgentEvents } from "./api/events";
import { theme } from "@siard-web/shared";
import AppMenu from "./AppMenu";
import ArchiveRunIndicator, {
  ArchiveRunAnnouncement,
} from "./ArchiveRunIndicator";
import LanguageMenu from "./LanguageMenu";
import { useAskBeforeUnload } from "./useAskBeforeUnload";
import AboutView from "./views/AboutView";
import ArchiveMetadataView from "./views/ArchiveMetadataView";
import ArchiveInspectView from "./views/ArchiveInspectView";
import ArchiveRunView from "./views/ArchiveRunView";
import SelectConnectionView from "./views/SelectConnectionView";
import ConnectionDetailsView from "./views/ConnectionDetailsView";
import DatabasePreviewView from "./views/DatabasePreviewView";
import LaunchFailedView from "./views/LaunchFailedView";
import LogView from "./views/LogView";
import OpenView from "./views/OpenView";
import StartView from "./views/StartView";
import { WideContentContext } from "./wideContent";
import ArchiveWizardLayout from "./wizard/ArchiveWizardLayout";

function Layout({ navigation }: { navigation: boolean }) {
  // the archive browser uses the full window width, as in the desktop app; other pages stay
  // narrow. In the wizard's preview step only the browser widens it, not the loading page
  const browsing = useMatch("/archives/*");
  const [wideContent, setWideContent] = useState(false);
  const fullWidth = browsing !== null || wideContent;
  return (
    <>
      <AppBar position="static" elevation={0}>
        <Toolbar variant="dense">
          <Typography
            component={navigation ? Link : "span"}
            to="/"
            sx={{ flexGrow: 1, color: "inherit", textDecoration: "none" }}
          >
            SIARD Suite
          </Typography>
          {navigation && (
            <>
              <ArchiveRunAnnouncement />
              <ArchiveRunIndicator />
              <LanguageMenu />
              <AppMenu />
            </>
          )}
        </Toolbar>
      </AppBar>
      <Container
        maxWidth={fullWidth ? false : "lg"}
        sx={{
          py: 3,
          display: "flex",
          flexDirection: "column",
          minHeight: "calc(100dvh - 48px)",
        }}
      >
        <WideContentContext value={setWideContent}>
          <Outlet />
        </WideContentContext>
      </Container>
    </>
  );
}

// application pages: this window counts as connected while one of them is shown
function ConnectedLayout() {
  const run = useAgentEvents();
  // no window knows whether it is the last one, whose closing cancels the run (add-archive-run design D11)
  useAskBeforeUnload(run?.state.state === "running");
  return (
    <CurrentArchiveRunContext value={run}>
      <Layout navigation />
    </CurrentArchiveRunContext>
  );
}

function Root() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Outlet />
    </ThemeProvider>
  );
}

/** The app's routes, for the data router (`createBrowserRouter`, in tests `createMemoryRouter`). */
export const routes = createRoutesFromElements(
  <Route element={<Root />}>
    <Route element={<ConnectedLayout />}>
      <Route index element={<StartView />} />
      <Route path="about" element={<AboutView />} />
      <Route path="log" element={<LogView />} />
      <Route path="open" element={<OpenView />} />
      <Route path="export" element={<OpenView purpose="export" />} />
      <Route path="archives/:archiveId/*" element={<ArchiveInspectView />} />
      <Route path="archive" element={<ArchiveWizardLayout />}>
        <Route index element={<SelectConnectionView />} />
        <Route path="connection" element={<ConnectionDetailsView />} />
        <Route path="preview/:previewId/*" element={<DatabasePreviewView />} />
        <Route path="metadata/:previewId" element={<ArchiveMetadataView />} />
        <Route path="run/:runId" element={<ArchiveRunView />} />
      </Route>
    </Route>
    {/* no session here, so no event stream and no navigation into the app */}
    <Route element={<Layout navigation={false} />}>
      <Route path="launch-failed" element={<LaunchFailedView />} />
    </Route>
  </Route>,
);
