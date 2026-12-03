import Link from "@mui/material/Link";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, useParams } from "react-router";
import { coreApi } from "../api/core";
import { useReportError } from "./errors";
import { PaneTitle } from "./PaneTitle";
import { SchemaFields } from "./SchemaFields";
import { GROUPS } from "./StructureTree";

/** The schema response of the schema in the address; the tree makes the same request, so it comes from the cache. */
export function useSchema(archiveId: string) {
  const s = Number(useParams().s);
  const schema = coreApi.useQuery(
    "get",
    "/api/archives/{archiveId}/schemas/{s}",
    { params: { path: { archiveId, s } } },
  );
  useReportError(schema.error);
  return schema;
}

/**
 * The schema's own page (design: schema page instead of the desktop's tables overview): its name
 * and description and a link to the overview of each group it has, in the tree's order.
 */
export function SchemaView({ archiveId }: { archiveId: string }) {
  const { t } = useTranslation();
  const schema = useSchema(archiveId);
  const data = schema.data;
  return (
    <>
      <PaneTitle kind={t("archive.kind.schema")}>{data?.name}</PaneTitle>
      <SchemaFields schema={data} />
      {data && (
        <List dense disablePadding>
          {GROUPS.filter((kind) => data[kind].length > 0).map((kind) => (
            <ListItem key={kind} disableGutters>
              {/* relative to this page's address, schemas/:s */}
              <Link component={RouterLink} to={kind}>
                {t(`archive.structure.${kind}`, { count: data[kind].length })}
              </Link>
            </ListItem>
          ))}
        </List>
      )}
    </>
  );
}
