import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import { useState } from "react";
import { NavLink, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import type { components } from "../api/core-schema";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { indent, TreeGroup } from "./TreeGroup";

type ArchiveDto = components["schemas"]["ArchiveDto"];
type SchemaRef = components["schemas"]["SchemaRef"];

/**
 * The database, then the schemas with their groups of types, tables, routines and views, then the
 * users, roles and privileges;
 * the links start at the browser's mount point, and the database links to the mount point itself
 * (its metadata view). Lists with count 0 get no entry.
 */
export function StructureTree({
  archiveId,
  mountPath,
  archive,
}: {
  archiveId: string;
  /** Absolute, ending in "/": a relative link would be resolved against the current page. */
  mountPath: string;
  /** The archive metadata response; undefined while it loads. */
  archive?: ArchiveDto;
}) {
  const { t } = useTranslation();
  const dbName = archive?.dbName;
  const schemas = archive?.schemas ?? [];
  const accessEntries = [
    { kind: "users", count: archive?.userCount ?? 0 },
    { kind: "roles", count: archive?.roleCount ?? 0 },
    { kind: "privileges", count: archive?.privilegeCount ?? 0 },
  ] as const;
  return (
    <List dense>
      {dbName !== undefined && (
        <ListItemButton
          component={NavLink}
          // without the trailing "/", like the address the app mounts the browser at
          to={mountPath.length > 1 ? mountPath.slice(0, -1) : mountPath}
          // marked only on the metadata view, not on every table below the mount point
          end
        >
          <ListItemText primary={dbName} />
        </ListItemButton>
      )}
      {schemas.map((schema) => (
        <SchemaNode
          key={schema.index}
          archiveId={archiveId}
          mountPath={mountPath}
          schema={schema}
        />
      ))}
      {accessEntries
        .filter((entry) => entry.count > 0)
        .map((entry) => (
          <ListItemButton
            key={entry.kind}
            component={NavLink}
            to={`${mountPath}${entry.kind}`}
          >
            <ListItemText
              primary={t(`archive.access.${entry.kind}.tree`, {
                count: entry.count,
              })}
            />
          </ListItemButton>
        ))}
    </List>
  );
}

/** A schema's groups, in the desktop's order, with the key of their entries in the schema response. */
const GROUPS = ["types", "tables", "routines", "views"] as const;
type GroupKind = (typeof GROUPS)[number];

function SchemaNode({
  archiveId,
  mountPath,
  schema,
}: {
  archiveId: string;
  mountPath: string;
  schema: SchemaRef;
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const schemaIndex = schema.index ?? 0;
  const detail = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}",
    {
      params: { path: { archiveId, s: schemaIndex } },
    },
  );
  useReportError(detail.error);
  // groups start collapsed, as in the desktop; the group of the shown page opens whenever the
  // address moves into it, and the user's folding stays while the browser navigates (this node
  // stays mounted)
  const schemaPath = `${mountPath}schemas/${schemaIndex}/`;
  const shownGroup = GROUPS.find(
    (kind) =>
      pathname === `${schemaPath}${kind}` ||
      pathname.startsWith(`${schemaPath}${kind}/`),
  );
  const [expanded, setExpanded] = useState<Record<GroupKind, boolean>>(() => ({
    types: shownGroup === "types",
    tables: shownGroup === "tables",
    routines: shownGroup === "routines",
    views: shownGroup === "views",
  }));
  // adjusted while rendering, not in an effect (react.dev, "you might not need an effect")
  const [openedFor, setOpenedFor] = useState(shownGroup);
  if (shownGroup !== openedFor) {
    setOpenedFor(shownGroup);
    if (shownGroup && !expanded[shownGroup]) {
      setExpanded({ ...expanded, [shownGroup]: true });
    }
  }
  const listLabels: Record<GroupKind, string> = {
    types: t("archive.types.title"),
    tables: t("tableContainer.title.tables"),
    routines: t("archive.routines.title"),
    views: t("tableContainer.title.views"),
  };
  return (
    <li>
      {/* a div: by default ListSubheader is an <li>, which may not sit in this <li> */}
      <ListSubheader component="div" disableSticky>
        {schema.name}
      </ListSubheader>
      <List dense disablePadding>
        {/* no group while the schema response loads, and none for an empty group */}
        {GROUPS.map((kind) => {
          const entries = detail.data?.[kind];
          if (!entries?.length) {
            return null;
          }
          return (
            <TreeGroup
              key={kind}
              label={t(`archive.structure.${kind}`, { count: entries.length })}
              depth={0}
              expanded={expanded[kind]}
              onToggle={() =>
                setExpanded((current) => ({
                  ...current,
                  [kind]: !current[kind],
                }))
              }
              listLabel={`${schema.name}: ${listLabels[kind]}`}
            >
              {entries.map((item) => (
                <ListItemButton
                  key={item.index}
                  component={NavLink}
                  to={`${schemaPath}${kind}/${item.index}`}
                  sx={{ pl: indent(1) }}
                >
                  <ListItemText primary={item.name} />
                </ListItemButton>
              ))}
            </TreeGroup>
          );
        })}
      </List>
    </li>
  );
}
