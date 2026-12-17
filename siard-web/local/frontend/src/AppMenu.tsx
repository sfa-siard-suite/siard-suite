import MenuIcon from "@mui/icons-material/Menu";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

/**
 * The toolbar's app menu (add-local-web-log-file design D5). Its entries are the app's own links,
 * so the archive page's navigation blocker asks before they leave unsaved changes.
 */
export default function AppMenu() {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  return (
    <>
      <IconButton
        color="inherit"
        aria-label={t("menu.title")}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <MenuIcon />
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={anchor !== null}
        onClose={() => setAnchor(null)}
      >
        <MenuItem component={Link} to="/about" onClick={() => setAnchor(null)}>
          {t("menu.item.info")}
        </MenuItem>
        <MenuItem component={Link} to="/log" onClick={() => setAnchor(null)}>
          {t("menu.item.showLogFile")}
        </MenuItem>
      </Menu>
    </>
  );
}
