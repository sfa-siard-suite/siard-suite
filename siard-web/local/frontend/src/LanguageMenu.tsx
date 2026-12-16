import CheckIcon from "@mui/icons-material/Check";
import TranslateIcon from "@mui/icons-material/Translate";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Snackbar from "@mui/material/Snackbar";
import { useState } from "react";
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

  async function choose(language: Language) {
    setAnchor(null);
    await i18n.changeLanguage(language);
    try {
      await fetchClient.PUT("/api/settings/language", { body: { language } });
      setFailure(null);
    } catch (error) {
      setFailure(isUnauthorized(error) ? "session" : "error");
    }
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
        <TranslateIcon fontSize="small" />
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
