import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import { NavLink } from "react-router";
import { useTranslation } from "react-i18next";
import type { components } from "../api/core-schema";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";

type ArchiveDto = components["schemas"]["ArchiveDto"];
type SchemaRef = components["schemas"]["SchemaRef"];

/**
 * The database, then the schemas with their tables and views, then the users, roles and privileges;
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
  const schemaIndex = schema.index ?? 0;
  const detail = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}",
    {
      params: { path: { archiveId, s: schemaIndex } },
    },
  );
  useReportError(detail.error);
  return (
    <li>
      {/* a div: by default ListSubheader is an <li>, which may not sit in this <li> */}
      <ListSubheader component="div" disableSticky>
        {schema.name}
      </ListSubheader>
      {(["tables", "views"] as const).map((kind) => (
        <List
          key={kind}
          dense
          disablePadding
          aria-label={`${schema.name}: ${t(`tableContainer.title.${kind}`)}`}
        >
          {(detail.data?.[kind] ?? []).map((item) => (
            <ListItemButton
              key={item.index}
              component={NavLink}
              to={`${mountPath}schemas/${schemaIndex}/${kind}/${item.index}`}
            >
              <ListItemText primary={item.name} />
            </ListItemButton>
          ))}
        </List>
      ))}
    </li>
  );
}
