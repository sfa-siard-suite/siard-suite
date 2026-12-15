import AppBar from "@mui/material/AppBar";
import Button from "@mui/material/Button";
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
import { useTranslation } from "react-i18next";
import { useAgentEvents } from "./api/events";
import { LeaveGuardProvider, useGuardedClick } from "./leave/LeaveGuard";
import { theme } from "@siard-web/shared";
import AboutView from "./views/AboutView";
import ArchiveInspectView from "./views/ArchiveInspectView";
import ArchiveView from "./views/ArchiveView";
import ConnectionDetailsView from "./views/ConnectionDetailsView";
import DatabasePreviewView from "./views/DatabasePreviewView";
import LaunchFailedView from "./views/LaunchFailedView";
import OpenView from "./views/OpenView";
import StartView from "./views/StartView";
import { WideContentContext } from "./wideContent";
import ArchiveWizardLayout from "./wizard/ArchiveWizardLayout";

function Layout({ navigation }: { navigation: boolean }) {
  const { t } = useTranslation();
  // the archive browser uses the full window width, as in the desktop app; other pages stay
  // narrow. In the wizard's preview step only the browser widens it, not the loading page
  const browsing = useMatch("/archives/*");
  const [wideContent, setWideContent] = useState(false);
  const fullWidth = browsing !== null || wideContent;
  // the archive page asks before these links leave unsaved changes (edit-archive-metadata design D8)
  const toHome = useGuardedClick("/");
  const toAbout = useGuardedClick("/about");
  return (
    <>
      <AppBar position="static" elevation={0}>
        <Toolbar variant="dense">
          <Typography
            component={navigation ? Link : "span"}
            to="/"
            onClick={navigation ? toHome : undefined}
            sx={{ flexGrow: 1, color: "inherit", textDecoration: "none" }}
          >
            SIARD Suite
          </Typography>
          {navigation && (
            <Button
              color="inherit"
              component={Link}
              to="/about"
              onClick={toAbout}
            >
              {t("menu.item.info")}
            </Button>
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
  useAgentEvents();
  return (
    <LeaveGuardProvider>
      <Layout navigation />
    </LeaveGuardProvider>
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
      <Route path="open" element={<OpenView />} />
      <Route path="archives/:archiveId/*" element={<ArchiveInspectView />} />
      <Route path="archive" element={<ArchiveWizardLayout />}>
        <Route index element={<ArchiveView />} />
        <Route path="connection" element={<ConnectionDetailsView />} />
        <Route path="preview/:previewId/*" element={<DatabasePreviewView />} />
      </Route>
    </Route>
    {/* no session here, so no event stream and no navigation into the app */}
    <Route element={<Layout navigation={false} />}>
      <Route path="launch-failed" element={<LaunchFailedView />} />
    </Route>
  </Route>,
);
