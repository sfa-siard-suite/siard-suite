import Box from "@mui/material/Box";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { MetadataField, MetadataFieldGroup } from "./MetadataField";

/**
 * The schema's name and description above a schema's overview (types, routines), as the desktop's
 * overview forms show them. The schema's own page leaves out the name (`withName={false}`), which
 * its heading shows.
 */
export function SchemaFields({
  schema,
  withName = true,
}: {
  schema: { name?: string; description?: string | null } | undefined;
  withName?: boolean;
}) {
  const { t } = useTranslation();
  const { s } = useParams();
  if (!schema) {
    return null;
  }
  return (
    <Box sx={{ mb: 3 }}>
      <MetadataFieldGroup>
        {withName && (
          <MetadataField
            label={t("archive.schema.field.name")}
            value={schema.name ?? ""}
          />
        )}
        <MetadataField
          label={t("archive.schema.field.description")}
          value={schema.description ?? ""}
          edit={{
            path: `/schemas/${s}`,
            field: "description",
            location: [schema.name ?? ""],
          }}
        />
      </MetadataFieldGroup>
    </Box>
  );
}
