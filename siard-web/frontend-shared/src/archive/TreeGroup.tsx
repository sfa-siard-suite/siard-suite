import ChevronRight from "@mui/icons-material/ChevronRight";
import ExpandMore from "@mui/icons-material/ExpandMore";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { NavLink } from "react-router";
import { ChangedDot } from "./editing/ChangedDot";
import { useNodeChanged } from "./editing/draft";

/** A tree entry's name, followed by the "changed" dot when its page or one below has a change (design D9). */
export function NodeName({ name, to }: { name: ReactNode; to?: string }) {
  const changed = useNodeChanged(to ?? "\0");
  return (
    <>
      {name}
      {to !== undefined && changed && <ChangedDot />}
    </>
  );
}

/** The left padding of a tree row at the given depth below the database, as the desktop indents. */
export const indent = (depth: number) => 1 + depth * 2;

/** The width of the toggle's slot left of a name; leaves keep it empty so names line up. */
export const TOGGLE_WIDTH = 3.5;

/**
 * A foldable node of the structure tree, like the desktop's tree items: a row and, when expanded,
 * its entries. The row shows the toggle on the left, as the desktop's arrow, then the node's name,
 * a link when the node has a page (`to`).
 */
export function TreeGroup({
  label,
  icon,
  to,
  depth,
  expanded,
  onToggle,
  listLabel,
  children,
}: {
  label: string;
  /** Shown between the toggle and the name, like the desktop's icon of the database. */
  icon?: ReactNode;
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
  return (
    <li>
      {/* only the icon expands or collapses, as in the desktop; the name opens the node's page */}
      <ListItem component="div" disablePadding sx={{ pl: indent(depth) }}>
        <IconButton
          size="small"
          aria-label={t("archive.structure.toggle", { name: label })}
          aria-expanded={expanded}
          onClick={onToggle}
          sx={{ width: (theme) => theme.spacing(TOGGLE_WIDTH), flexShrink: 0 }}
        >
          {expanded ? (
            <ExpandMore fontSize="small" />
          ) : (
            <ChevronRight fontSize="small" />
          )}
        </IconButton>
        {to === undefined ? (
          // padded like a dense ListItemButton, so the names line up
          <ListItemText primary={label} sx={{ pl: 0.5, py: 0.5 }} />
        ) : (
          <ListItemButton component={NavLink} to={to} end sx={{ pl: 0.5 }}>
            {icon && (
              <ListItemIcon sx={{ minWidth: 0, mr: 1 }}>{icon}</ListItemIcon>
            )}
            <ListItemText primary={<NodeName name={label} to={to} />} />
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
