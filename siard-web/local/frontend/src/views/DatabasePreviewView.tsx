import {
  type ComponentProps,
  type ReactNode,
  useCallback,
  useEffect,
  useState,
} from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router";
import { ArchiveBrowser } from "@siard-web/shared";
import { $api, ApiError, fetchClient, isUnauthorized } from "../api/client";
import type { components } from "../api/schema";
import { useWideContent } from "../wideContent";
import { FORM_MAX_WIDTH } from "../wizard/archiveSteps";
import { useStepExit } from "../wizard/WizardActionsContext";
import { asConnectionFormState, connectionPath } from "./connectionFormState";

type PreviewState = components["schemas"]["PreviewState"];

/** What the page shows: the stream's last state, or why there is no stream. */
type Shown = PreviewState | { state: "session" } | { state: "gone" };

/**
 * The preview step at `/archive/preview/:previewId` (design D8): follows the preview's event
 * stream, shows its progress or failure, and once ready the structure of its archive. Back and a
 * confirmed Cancel close the preview; Back returns to the details form with the values from
 * before, without the password.
 */
export default function DatabasePreviewView() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { previewId = "" } = useParams();
  const formState = asConnectionFormState(useLocation().state);
  const [shown, setShown] = useState<Shown>({ state: "loading", percent: 0 });

  useEffect(() => {
    const source = new EventSource(
      `/api/database-previews/${encodeURIComponent(previewId)}/events`,
    );
    let ended = false;
    source.addEventListener("state", (message: MessageEvent<string>) => {
      const next = JSON.parse(message.data) as PreviewState;
      setShown(next);
      if (next.state !== "loading") {
        // the agent ends the stream; closing stops the browser from reconnecting
        ended = true;
        source.close();
      }
    });
    source.onerror = () => {
      // a refused stream (401, 404) is closed; a dropped one reconnects by itself
      if (ended || source.readyState !== EventSource.CLOSED) {
        return;
      }
      // EventSource hides the status: ask a cheap endpoint whether the session is gone
      fetchClient.GET("/api/system/info").then(
        () => setShown({ state: "gone" }),
        (error: unknown) =>
          setShown({ state: isUnauthorized(error) ? "session" : "gone" }),
      );
    };
    return () => source.close();
  }, [previewId]);

  const close = useCallback(() => {
    fetchClient
      .DELETE("/api/database-previews/{previewId}", {
        params: { path: { previewId } },
      })
      .catch(() => {
        // already closed or the session is gone: leaving is still what the user asked for
      });
  }, [previewId]);
  const back = useCallback(() => {
    close();
    void navigate(formState ? connectionPath(formState) : "/archive", {
      state: formState,
    });
  }, [close, navigate, formState]);
  useStepExit({ onBack: back, onCancel: close });

  if (shown.state === "ready") {
    // only the archive browser uses the step's whole width
    return <PreviewBrowser archiveId={shown.archiveId} />;
  }
  return <FormWidth>{message(shown)}</FormWidth>;

  function message(state: Exclude<Shown, { state: "ready" }>) {
    switch (state.state) {
      case "loading":
        return (
          <Box sx={{ display: "grid", gap: 1 }}>
            <Typography>{t("databasePreview.loading")}</Typography>
            <LinearProgress
              variant="determinate"
              value={state.percent}
              aria-label={t("databasePreview.progress")}
            />
          </Box>
        );
      case "failed":
        return (
          <Alert severity="error">
            {t(`databasePreview.problem.${state.problem}`)}
          </Alert>
        );
      case "session":
        return <Alert severity="warning">{t("session.missing")}</Alert>;
      default:
        // cancelled elsewhere, closed or unknown
        return <Alert severity="warning">{t("databasePreview.gone")}</Alert>;
    }
  }
}

/** The connection form's centered width, for everything on this step but the browser. */
function FormWidth({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ width: "100%", maxWidth: FORM_MAX_WIDTH, mx: "auto" }}>
      {children}
    </Box>
  );
}

function PreviewBrowser({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const [sessionLost, setSessionLost] = useState(false);
  const onUnauthorized = useCallback(() => setSessionLost(true), []);
  // same query key as the browser's own archive query, so this sends no extra request
  const archive = $api.useQuery("get", "/api/archives/{archiveId}", {
    params: { path: { archiveId } },
  });
  // a thrown ApiError, which the generated error type does not know
  const error: unknown = archive.error;
  if (sessionLost || isUnauthorized(error)) {
    return (
      <FormWidth>
        <Alert severity="warning">{t("session.missing")}</Alert>
      </FormWidth>
    );
  }
  if (error instanceof ApiError && error.status === 404) {
    return (
      <FormWidth>
        <Alert severity="warning">{t("databasePreview.gone")}</Alert>
      </FormWidth>
    );
  }
  return (
    <WideArchiveBrowser
      archiveId={archiveId}
      onUnauthorized={onUnauthorized}
      structureOnly
    />
  );
}

/** Only the browser itself widens the page; its messages keep the form width. */
function WideArchiveBrowser(props: ComponentProps<typeof ArchiveBrowser>) {
  useWideContent();
  return <ArchiveBrowser {...props} />;
}
