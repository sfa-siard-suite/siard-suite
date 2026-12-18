import CheckIcon from "@mui/icons-material/Check";
import LanguageIcon from "@mui/icons-material/Language";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Snackbar from "@mui/material/Snackbar";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Language } from "@siard-web/shared";
import { fetchClient, isUnauthorized } from "./api/client";

// each language in its own language, so a user who switched to one they cannot read finds theirs
const languages: { code: Language; name: string }[] = [
  { code: "de", name: "Deutsch" },
  { code: "fr", name: "Français" },
  { code: "it", name: "Italiano" },
  { code: "en", name: "English" },
];

/** The toolbar's language menu (design D4): switches at once, then stores the choice in the agent. */
export default function LanguageMenu() {
  const { t, i18n } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [failure, setFailure] = useState<"session" | "error" | null>(null);

  // one store request at a time, so the agent keeps the last choice; a choice made meanwhile waits here
  const saving = useRef(false);
  const waiting = useRef<Language | null>(null);

  async function choose(language: Language) {
    setAnchor(null);
    await i18n.changeLanguage(language);
    if (saving.current) {
      waiting.current = language;
      return;
    }
    saving.current = true;
    let next: Language | null = language;
    while (next !== null) {
      let outcome: typeof failure = null;
      try {
        await fetchClient.PUT("/api/settings/language", {
          body: { language: next },
        });
      } catch (error) {
        outcome = isUnauthorized(error) ? "session" : "error";
      }
      next = waiting.current;
      waiting.current = null;
      // only the last choice reports its outcome
      if (next === null) setFailure(outcome);
    }
    saving.current = false;
  }

  return (
    <>
      <Button
        color="inherit"
        aria-label={t("menu.item.language")}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <LanguageIcon fontSize="small" />
        {/* icon only in narrow windows, so the toolbar fits at 360 px */}
        <Box
          component="span"
          sx={{ display: { xs: "none", sm: "inline" }, ml: 1 }}
        >
          {t("menu.item.language")}
        </Box>
      </Button>
      <Menu
        anchorEl={anchor}
        open={anchor !== null}
        onClose={() => setAnchor(null)}
      >
        {languages.map(({ code, name }) => (
          <MenuItem
            key={code}
            lang={code}
            role="menuitemradio"
            aria-checked={i18n.language === code}
            selected={i18n.language === code}
            onClick={() => void choose(code)}
          >
            <ListItemIcon>
              {i18n.language === code && <CheckIcon fontSize="small" />}
            </ListItemIcon>
            {name}
          </MenuItem>
        ))}
      </Menu>
      {failure && (
        <Snackbar open onClose={() => setFailure(null)}>
          <Alert
            severity={failure === "session" ? "warning" : "error"}
            onClose={() => setFailure(null)}
          >
            {failure === "session"
              ? t("session.missing")
              : t("language.saveError")}
          </Alert>
        </Snackbar>
      )}
    </>
  );
}
