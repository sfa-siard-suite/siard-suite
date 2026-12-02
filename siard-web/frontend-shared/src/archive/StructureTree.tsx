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
type TypeRef = components["schemas"]["TypeRef"];
type RoutineRef = components["schemas"]["RoutineRef"];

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

/** The node a type or routine lists its children under, e.g. "types/0/attributes". */
const CHILD_NODES: Partial<Record<GroupKind, string>> = {
  types: "attributes",
  routines: "parameters",
};

/**
 * The trail to the shown page, like a breadcrumb: the tree nodes of a schema that the page lies
 * in. `pagePath` is the page's address below the schema; for `types/0/attributes/2` the trail is
 * the group `types`, the type `types/0`, its node `types/0/attributes` and the attribute itself.
 * A type's or routine's own page also opens its attributes or parameters node, so the user sees
 * what it contains.
 */
function trailOf(pagePath: string): string[] {
  const segments = pagePath.split("/").filter(Boolean);
  const nodes = segments.map((_, depth) =>
    segments.slice(0, depth + 1).join("/"),
  );
  const child = CHILD_NODES[segments[0] as GroupKind];
  if (child && segments.length === 2) {
    nodes.push(`${segments[0]}/${segments[1]}/${child}`);
  }
  return nodes;
}

/**
 * Which nodes of a schema are expanded. All start collapsed, as in the desktop; the nodes of the
 * shown page expand whenever the address moves into them, and the user's folding stays while the
 * browser navigates (the schema's node stays mounted).
 */
function useFolding(pagePath: string) {
  const trail = trailOf(pagePath).join("|");
  const [expanded, setExpanded] = useState(() => new Set(trailOf(pagePath)));
  // adjusted while rendering, not in an effect (react.dev, "you might not need an effect")
  const [lastTrail, setLastTrail] = useState(trail);
  if (trail !== lastTrail) {
    setLastTrail(trail);
    const toExpand = trailOf(pagePath).filter((node) => !expanded.has(node));
    if (toExpand.length > 0) {
      setExpanded(new Set([...expanded, ...toExpand]));
    }
  }
  return {
    isExpanded: (node: string) => expanded.has(node),
    toggle: (node: string) =>
      setExpanded((current) => {
        const next = new Set(current);
        if (!next.delete(node)) {
          next.add(node);
        }
        return next;
      }),
  };
}

type Folding = ReturnType<typeof useFolding>;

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
  const schemaDetail = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}",
    {
      params: { path: { archiveId, s: schemaIndex } },
    },
  );
  useReportError(schemaDetail.error);
  const schemaPath = `${mountPath}schemas/${schemaIndex}/`;
  const folding = useFolding(
    pathname.startsWith(schemaPath) ? pathname.slice(schemaPath.length) : "",
  );
  const groupTitles: Record<GroupKind, string> = {
    types: t("archive.types.title"),
    tables: t("tableContainer.title.tables"),
    routines: t("archive.routines.title"),
    views: t("tableContainer.title.views"),
  };
  // the groups with an overview page of their own
  const groupPages: Partial<Record<GroupKind, string>> = {
    types: `${schemaPath}types`,
    routines: `${schemaPath}routines`,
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
          const entries = schemaDetail.data?.[kind];
          if (!entries?.length) {
            return null;
          }
          return (
            <TreeGroup
              key={kind}
              label={t(`archive.structure.${kind}`, { count: entries.length })}
              to={groupPages[kind]}
              depth={0}
              expanded={folding.isExpanded(kind)}
              onToggle={() => folding.toggle(kind)}
              listLabel={`${schema.name}: ${groupTitles[kind]}`}
            >
              {kind === "types"
                ? schemaDetail.data?.types.map((type) => (
                    <TypeNode
                      key={type.index}
                      archiveId={archiveId}
                      schemaIndex={schemaIndex}
                      schemaPath={schemaPath}
                      type={type}
                      folding={folding}
                    />
                  ))
                : kind === "routines"
                  ? schemaDetail.data?.routines.map((routine) => (
                      <RoutineNode
                        key={routine.index}
                        archiveId={archiveId}
                        schemaIndex={schemaIndex}
                        schemaPath={schemaPath}
                        routine={routine}
                        folding={folding}
                      />
                    ))
                  : entries.map((entry) => (
                      <TreeLink
                        key={entry.index}
                        to={`${schemaPath}${kind}/${entry.index}`}
                        depth={1}
                        name={entry.name}
                      />
                    ))}
            </TreeGroup>
          );
        })}
      </List>
    </li>
  );
}

/** An entry of the tree without entries of its own. */
function TreeLink({
  to,
  depth,
  name,
}: {
  to: string;
  depth: number;
  name: string | undefined;
}) {
  return (
    <ListItemButton component={NavLink} to={to} sx={{ pl: indent(depth) }}>
      <ListItemText primary={name} />
    </ListItemButton>
  );
}

/**
 * A type or routine and, below it, its "Attributes (n)" or "Parameters (n)" node with the
 * attributes or parameters (design: an attributes node like the desktop's parameters node); one
 * without them has neither. Their names come with the type's or routine's own request, which the
 * caller makes once the node is expanded.
 */
function ParentNode({
  schemaPath,
  parentNode,
  name,
  childrenNode,
  childrenLabel,
  childrenTitle,
  childCount,
  childNames,
  folding,
}: {
  schemaPath: string;
  /** The node's address below the schema, e.g. `types/1`. */
  parentNode: string;
  name: string | undefined;
  /** The address of the node listing the children, e.g. `types/1/attributes`. */
  childrenNode: string;
  /** The label of that node, e.g. "Attributes (3)". */
  childrenLabel: string;
  /** Its list's title, e.g. "Attributes". */
  childrenTitle: string;
  childCount: number;
  /** The children's names; undefined until the request is answered. */
  childNames: (string | undefined)[] | undefined;
  folding: Folding;
}) {
  if (childCount === 0) {
    return <TreeLink to={`${schemaPath}${parentNode}`} depth={1} name={name} />;
  }
  return (
    <TreeGroup
      label={name ?? ""}
      to={`${schemaPath}${parentNode}`}
      depth={1}
      expanded={folding.isExpanded(parentNode)}
      onToggle={() => folding.toggle(parentNode)}
      listLabel={name ?? ""}
    >
      <TreeGroup
        label={childrenLabel}
        to={`${schemaPath}${childrenNode}`}
        depth={2}
        expanded={folding.isExpanded(childrenNode)}
        onToggle={() => folding.toggle(childrenNode)}
        listLabel={`${name}: ${childrenTitle}`}
      >
        {childNames?.map((childName, index) => (
          <TreeLink
            key={index}
            to={`${schemaPath}${childrenNode}/${index}`}
            depth={3}
            name={childName}
          />
        ))}
      </TreeGroup>
    </TreeGroup>
  );
}

/** A type with its attributes, loaded once the type is expanded. */
function TypeNode({
  archiveId,
  schemaIndex,
  schemaPath,
  type,
  folding,
}: {
  archiveId: string;
  schemaIndex: number;
  schemaPath: string;
  type: TypeRef;
  folding: Folding;
}) {
  const { t } = useTranslation();
  const typeNode = `types/${type.index}`;
  const attributeCount = type.attributeCount ?? 0;
  const typeExpanded = folding.isExpanded(typeNode);
  const typeDetail = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}/types/{t}",
    { params: { path: { archiveId, s: schemaIndex, t: type.index ?? 0 } } },
    { enabled: typeExpanded && attributeCount > 0 },
  );
  useReportError(typeDetail.error);
  return (
    <ParentNode
      schemaPath={schemaPath}
      parentNode={typeNode}
      name={type.name}
      childrenNode={`${typeNode}/attributes`}
      childrenLabel={t("archive.structure.attributes", {
        count: attributeCount,
      })}
      childrenTitle={t("archive.type.attributes")}
      childCount={attributeCount}
      childNames={typeDetail.data?.attributes.map(
        (attribute) => attribute.name,
      )}
      folding={folding}
    />
  );
}

/** A routine with its parameters, loaded once the routine is expanded. */
function RoutineNode({
  archiveId,
  schemaIndex,
  schemaPath,
  routine,
  folding,
}: {
  archiveId: string;
  schemaIndex: number;
  schemaPath: string;
  routine: RoutineRef;
  folding: Folding;
}) {
  const { t } = useTranslation();
  const routineNode = `routines/${routine.index}`;
  const parameterCount = routine.parameterCount ?? 0;
  const routineExpanded = folding.isExpanded(routineNode);
  const routineDetail = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}/routines/{r}",
    { params: { path: { archiveId, s: schemaIndex, r: routine.index ?? 0 } } },
    { enabled: routineExpanded && parameterCount > 0 },
  );
  useReportError(routineDetail.error);
  return (
    <ParentNode
      schemaPath={schemaPath}
      parentNode={routineNode}
      name={routine.name}
      childrenNode={`${routineNode}/parameters`}
      childrenLabel={t("archive.structure.parameters", {
        count: parameterCount,
      })}
      childrenTitle={t("archive.routine.parameters")}
      childCount={parameterCount}
      childNames={routineDetail.data?.parameters.map(
        (parameter) => parameter.name,
      )}
      folding={folding}
    />
  );
}
