import ExpandLess from "@mui/icons-material/ExpandLess";
import ExpandMore from "@mui/icons-material/ExpandMore";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { NavLink } from "react-router";

/** The left padding of a tree row at the given depth below a schema. */
export const indent = (depth: number) => 2 + depth * 2;

/**
 * A foldable node of the structure tree, like the desktop's tree items: a row and, when expanded,
 * its entries. The row shows the node's name, a link when the node has a page (`to`), and a
 * toggle button.
 */
export function TreeGroup({
  label,
  to,
  depth,
  expanded,
  onToggle,
  listLabel,
  children,
}: {
  label: string;
  /** The node's own page, if it has one. */
  to?: string;
  depth: number;
  expanded: boolean;
  onToggle: () => void;
  /** The accessible name of the list of entries. */
  listLabel: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const icon = expanded ? (
    <ExpandLess fontSize="small" />
  ) : (
    <ExpandMore fontSize="small" />
  );
  return (
    <li>
      {/* only the icon expands or collapses, as in the desktop; the name opens the node's page */}
      <ListItem
        component="div"
        disablePadding
        secondaryAction={
          <IconButton
            edge="end"
            size="small"
            aria-label={t("archive.structure.toggle", { name: label })}
            aria-expanded={expanded}
            onClick={onToggle}
          >
            {icon}
          </IconButton>
        }
      >
        {to === undefined ? (
          // padded like a dense ListItemButton, so the names line up
          <ListItemText primary={label} sx={{ pl: indent(depth), py: 0.5 }} />
        ) : (
          <ListItemButton
            component={NavLink}
            to={to}
            end
            sx={{ pl: indent(depth) }}
          >
            <ListItemText primary={label} />
          </ListItemButton>
        )}
      </ListItem>
      <Collapse in={expanded} unmountOnExit>
        <List dense disablePadding aria-label={listLabel}>
          {children}
        </List>
      </Collapse>
    </li>
  );
}
