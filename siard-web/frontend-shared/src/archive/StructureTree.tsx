import Storage from "@mui/icons-material/Storage";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import { useState } from "react";
import { NavLink, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import type { components } from "../api/core-schema";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { indent, NodeName, TOGGLE_WIDTH, TreeGroup } from "./TreeGroup";

type ArchiveDto = components["schemas"]["ArchiveDto"];
type SchemaRef = components["schemas"]["SchemaRef"];
type TypeRef = components["schemas"]["TypeRef"];
type RoutineRef = components["schemas"]["RoutineRef"];
type TableRef = components["schemas"]["TableRef"];
type ViewRef = components["schemas"]["ViewRef"];

/**
 * The tree as the desktop builds it: the database and below it "Schemas (n)" with each schema and its groups of
 * types, tables, routines and views, then the users, roles and privileges. A node is addressed by
 * its page's path below the mount point (e.g. `schemas/0/tables`); the links start at the mount
 * point, and the database links to the mount point itself (its metadata view). Lists with count 0
 * get no entry.
 */
export function StructureTree({
  archiveId,
  mountPath,
  archive,
  structureOnly = false,
}: {
  archiveId: string;
  /** Leaves out the "Records (n)" nodes, for an archive without table data. */
  structureOnly?: boolean;
  /** Absolute, ending in "/": a relative link would be resolved against the current page. */
  mountPath: string;
  /** The archive metadata response; undefined while it loads. */
  archive?: ArchiveDto;
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const folding = useFolding(
    pathname.startsWith(mountPath) ? pathname.slice(mountPath.length) : "",
  );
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
        <TreeGroup
          label={dbName}
          icon={<Storage fontSize="small" />}
          // without the trailing "/", like the address the app mounts the browser at
          to={mountPath.length > 1 ? mountPath.slice(0, -1) : mountPath}
          depth={0}
          expanded={folding.isExpanded("")}
          onToggle={() => folding.toggle("")}
          listLabel={dbName}
        >
          {schemas.length > 0 && (
            <TreeGroup
              label={t("archive.structure.schemas", { count: schemas.length })}
              to={`${mountPath}schemas`}
              depth={1}
              expanded={folding.isExpanded("schemas")}
              onToggle={() => folding.toggle("schemas")}
              listLabel={t("tableContainer.title.schemas")}
            >
              {schemas.map((schema) => (
                <SchemaNode
                  key={schema.index}
                  archiveId={archiveId}
                  mountPath={mountPath}
                  schema={schema}
                  folding={folding}
                  structureOnly={structureOnly}
                />
              ))}
            </TreeGroup>
          )}
          {accessEntries
            .filter((entry) => entry.count > 0)
            .map((entry) => (
              <TreeLink
                key={entry.kind}
                to={`${mountPath}${entry.kind}`}
                depth={1}
                name={t(`archive.access.${entry.kind}.tree`, {
                  count: entry.count,
                })}
              />
            ))}
        </TreeGroup>
      )}
    </List>
  );
}

/** A schema's groups, in the desktop's order, with the key of their entries in the schema response. */
export const GROUPS = ["types", "tables", "routines", "views"] as const;
type GroupKind = (typeof GROUPS)[number];

/**
 * The trail to the shown page, like a breadcrumb: the tree nodes that the page lies in. `pagePath`
 * is the page's address below the mount point; for `schemas/0/types/1` the trail is `schemas`,
 * `schemas/0`, `schemas/0/types` and the type `schemas/0/types/1` itself.
 */
function trailOf(pagePath: string): string[] {
  const segments = pagePath.split("/").filter(Boolean);
  return segments.map((_, depth) => segments.slice(0, depth + 1).join("/"));
}

/**
 * The nodes the desktop shows expanded at first (TreeBuilder). A node is its page's address below
 * the mount point, so the database is `""`.
 */
function expandedAtFirst(node: string): boolean {
  const segments = node.split("/").filter(Boolean);
  if (segments.length === 0) {
    return true; // the database
  }
  if (segments[0] !== "schemas" || segments.length < 2) {
    return false; // "Schemas (n)" and everything outside the schemas
  }
  return (
    segments.length === 2 || // a schema
    (segments.length === 3 && segments[2] === "tables") // its "Tables (n)"
  );
}

/**
 * Which nodes are expanded. At first, as in the desktop, the database, a schema and its tables are expanded and
 * every other node collapsed; when the tree first loads on an address (a bookmark, a reload), the
 * nodes above that page start expanded too, so its entry is visible. Then only the user's click
 * on a node's icon expands or collapses it; selecting an entry does not.
 */
function useFolding(pagePath: string) {
  // the nodes whose state differs from the desktop's starting state
  const [changed, setChanged] = useState(
    () =>
      new Set(
        trailOf(pagePath)
          .slice(0, -1)
          .filter((node) => !expandedAtFirst(node)),
      ),
  );
  return {
    isExpanded: (node: string) => expandedAtFirst(node) !== changed.has(node),
    toggle: (node: string) =>
      setChanged((current) => {
        const next = new Set(current);
        if (!next.delete(node)) {
          next.add(node);
        }
        return next;
      }),
  };
}

type Folding = ReturnType<typeof useFolding>;

/** A schema: foldable, with its groups below it, which come with the schema's own request. */
function SchemaNode({
  archiveId,
  mountPath,
  schema,
  folding,
  structureOnly,
}: {
  archiveId: string;
  mountPath: string;
  schema: SchemaRef;
  folding: Folding;
  structureOnly: boolean;
}) {
  const schemaNode = `schemas/${schema.index ?? 0}`;
  return (
    <TreeGroup
      label={schema.name ?? ""}
      to={`${mountPath}${schemaNode}`}
      depth={2}
      expanded={folding.isExpanded(schemaNode)}
      onToggle={() => folding.toggle(schemaNode)}
      listLabel={schema.name ?? ""}
    >
      <SchemaGroups
        archiveId={archiveId}
        mountPath={mountPath}
        schema={schema}
        folding={folding}
        structureOnly={structureOnly}
      />
    </TreeGroup>
  );
}

function SchemaGroups({
  archiveId,
  mountPath,
  schema,
  folding,
  structureOnly,
}: {
  archiveId: string;
  mountPath: string;
  schema: SchemaRef;
  folding: Folding;
  structureOnly: boolean;
}) {
  const { t } = useTranslation();
  const schemaIndex = schema.index ?? 0;
  const schemaDetail = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}",
    {
      params: { path: { archiveId, s: schemaIndex } },
    },
  );
  useReportError(schemaDetail.error);
  const schemaNode = `schemas/${schemaIndex}`;
  const groupTitles: Record<GroupKind, string> = {
    types: t("archive.types.title"),
    tables: t("tableContainer.title.tables"),
    routines: t("archive.routines.title"),
    views: t("tableContainer.title.views"),
  };
  // no group while the schema response loads, and none for an empty group
  return GROUPS.map((kind) => {
    const entries = schemaDetail.data?.[kind];
    if (!entries?.length) {
      return null;
    }
    const groupNode = `${schemaNode}/${kind}`;
    return (
      <TreeGroup
        key={kind}
        label={t(`archive.structure.${kind}`, { count: entries.length })}
        to={`${mountPath}${groupNode}`}
        depth={3}
        expanded={folding.isExpanded(groupNode)}
        onToggle={() => folding.toggle(groupNode)}
        listLabel={`${schema.name}: ${groupTitles[kind]}`}
      >
        {kind === "types"
          ? schemaDetail.data?.types.map((type) => (
              <TypeNode
                key={type.index}
                archiveId={archiveId}
                schemaIndex={schemaIndex}
                mountPath={mountPath}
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
                  mountPath={mountPath}
                  routine={routine}
                  folding={folding}
                />
              ))
            : kind === "tables"
              ? schemaDetail.data?.tables.map((table) => (
                  <TableNode
                    key={table.index}
                    archiveId={archiveId}
                    schemaIndex={schemaIndex}
                    mountPath={mountPath}
                    tableNode={`${groupNode}/${table.index}`}
                    table={table}
                    folding={folding}
                    structureOnly={structureOnly}
                  />
                ))
              : schemaDetail.data?.views.map((view) => (
                  <ViewNode
                    key={view.index}
                    archiveId={archiveId}
                    schemaIndex={schemaIndex}
                    mountPath={mountPath}
                    viewNode={`${groupNode}/${view.index}`}
                    view={view}
                    folding={folding}
                  />
                ))}
      </TreeGroup>
    );
  });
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
    // the toggle's slot stays empty, so the name lines up with its foldable siblings'
    <ListItemButton
      component={NavLink}
      to={to}
      sx={{ pl: indent(depth) + TOGGLE_WIDTH + 0.5 }}
    >
      <ListItemText primary={<NodeName name={name} to={to} />} />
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
  mountPath,
  parentNode,
  name,
  childrenNode,
  childrenLabel,
  childrenTitle,
  childCount,
  childNames,
  folding,
}: {
  mountPath: string;
  /** The node's address below the mount point, e.g. `schemas/0/types/1`. */
  parentNode: string;
  name: string | undefined;
  /** The address of the node listing the children, e.g. `schemas/0/types/1/attributes`. */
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
    return <TreeLink to={`${mountPath}${parentNode}`} depth={4} name={name} />;
  }
  return (
    <TreeGroup
      label={name ?? ""}
      to={`${mountPath}${parentNode}`}
      depth={4}
      expanded={folding.isExpanded(parentNode)}
      onToggle={() => folding.toggle(parentNode)}
      listLabel={name ?? ""}
    >
      <TreeGroup
        label={childrenLabel}
        to={`${mountPath}${childrenNode}`}
        depth={5}
        expanded={folding.isExpanded(childrenNode)}
        onToggle={() => folding.toggle(childrenNode)}
        listLabel={`${name}: ${childrenTitle}`}
      >
        {childNames?.map((childName, index) => (
          <TreeLink
            key={index}
            to={`${mountPath}${childrenNode}/${index}`}
            depth={6}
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
  mountPath,
  type,
  folding,
}: {
  archiveId: string;
  schemaIndex: number;
  mountPath: string;
  type: TypeRef;
  folding: Folding;
}) {
  const { t } = useTranslation();
  const typeNode = `schemas/${schemaIndex}/types/${type.index}`;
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
      mountPath={mountPath}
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
  mountPath,
  routine,
  folding,
}: {
  archiveId: string;
  schemaIndex: number;
  mountPath: string;
  routine: RoutineRef;
  folding: Folding;
}) {
  const { t } = useTranslation();
  const routineNode = `schemas/${schemaIndex}/routines/${routine.index}`;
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
      mountPath={mountPath}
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

/**
 * "Columns (n)" below a table or view, as in the desktop: its page is the table's or view's, and it
 * lists the columns, each opening its column page. The names come with the table's or view's own
 * request, which the caller makes once the table or view is expanded.
 */
function ColumnsNode({
  mountPath,
  parentNode,
  parentName,
  columnCount,
  columnNames,
  folding,
}: {
  mountPath: string;
  /** The table's or view's address below the mount point, e.g. `schemas/0/tables/1`. */
  parentNode: string;
  parentName: string | undefined;
  columnCount: number;
  /** The columns' names; undefined until the request is answered. */
  columnNames: (string | undefined)[] | undefined;
  folding: Folding;
}) {
  const { t } = useTranslation();
  const columnsNode = `${parentNode}/columns`;
  return (
    <TreeGroup
      label={t("archive.structure.columns", { count: columnCount })}
      to={`${mountPath}${columnsNode}`}
      depth={5}
      expanded={folding.isExpanded(columnsNode)}
      onToggle={() => folding.toggle(columnsNode)}
      listLabel={`${parentName}: ${t("tableContainer.title.columns")}`}
    >
      {columnNames?.map((name, index) => (
        <TreeLink
          key={index}
          to={`${mountPath}${columnsNode}/${index}`}
          depth={6}
          name={name}
        />
      ))}
    </TreeGroup>
  );
}

/**
 * A table and, below it, as in the desktop, "Columns (n)" and "Records (n)" (the records page); a
 * node with count 0 is left out, and a table without both is a leaf.
 */
function TableNode({
  archiveId,
  schemaIndex,
  mountPath,
  tableNode,
  table,
  folding,
  structureOnly,
}: {
  archiveId: string;
  schemaIndex: number;
  mountPath: string;
  /** The table's address below the mount point, e.g. `schemas/0/tables/1`. */
  tableNode: string;
  table: TableRef;
  folding: Folding;
  structureOnly: boolean;
}) {
  const { t } = useTranslation();
  const columnCount = table.columnCount ?? 0;
  // a preview counts the rows but holds none
  const rows = structureOnly ? 0 : (table.rows ?? 0);
  const tableExpanded = folding.isExpanded(tableNode);
  const tableDetail = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}/tables/{t}",
    { params: { path: { archiveId, s: schemaIndex, t: table.index ?? 0 } } },
    { enabled: tableExpanded && columnCount > 0 },
  );
  useReportError(tableDetail.error);
  if (columnCount === 0 && rows === 0) {
    return (
      <TreeLink to={`${mountPath}${tableNode}`} depth={4} name={table.name} />
    );
  }
  return (
    <TreeGroup
      label={table.name ?? ""}
      to={`${mountPath}${tableNode}`}
      depth={4}
      expanded={tableExpanded}
      onToggle={() => folding.toggle(tableNode)}
      listLabel={table.name ?? ""}
    >
      {columnCount > 0 && (
        <ColumnsNode
          mountPath={mountPath}
          parentNode={tableNode}
          parentName={table.name}
          columnCount={columnCount}
          columnNames={tableDetail.data?.columns.map((column) => column.name)}
          folding={folding}
        />
      )}
      {rows > 0 && (
        <TreeLink
          to={`${mountPath}${tableNode}/records`}
          depth={5}
          name={t("archive.structure.records", { count: rows })}
        />
      )}
    </TreeGroup>
  );
}

/** A view and, below it, as in the desktop, "Columns (n)"; a view without columns is a leaf. */
function ViewNode({
  archiveId,
  schemaIndex,
  mountPath,
  viewNode,
  view,
  folding,
}: {
  archiveId: string;
  schemaIndex: number;
  mountPath: string;
  /** The view's address below the mount point, e.g. `schemas/0/views/1`. */
  viewNode: string;
  view: ViewRef;
  folding: Folding;
}) {
  const columnCount = view.columnCount ?? 0;
  const viewExpanded = folding.isExpanded(viewNode);
  const viewDetail = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}/views/{v}",
    { params: { path: { archiveId, s: schemaIndex, v: view.index ?? 0 } } },
    { enabled: viewExpanded && columnCount > 0 },
  );
  useReportError(viewDetail.error);
  if (columnCount === 0) {
    return (
      <TreeLink to={`${mountPath}${viewNode}`} depth={4} name={view.name} />
    );
  }
  return (
    <TreeGroup
      label={view.name ?? ""}
      to={`${mountPath}${viewNode}`}
      depth={4}
      expanded={viewExpanded}
      onToggle={() => folding.toggle(viewNode)}
      listLabel={view.name ?? ""}
    >
      <ColumnsNode
        mountPath={mountPath}
        parentNode={viewNode}
        parentName={view.name}
        columnCount={columnCount}
        columnNames={viewDetail.data?.columns.map((column) => column.name)}
        folding={folding}
      />
    </TreeGroup>
  );
}
