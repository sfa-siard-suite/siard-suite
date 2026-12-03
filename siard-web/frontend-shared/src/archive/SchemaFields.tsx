import Box from "@mui/material/Box";
import { useTranslation } from "react-i18next";
import { MetadataField, MetadataFieldGroup } from "./MetadataField";

/**
 * The schema's name and description above a schema's overview (types, routines), as the desktop's
 * overview forms show them.
 */
export function SchemaFields({
  schema,
}: {
  schema: { name?: string; description?: string | null } | undefined;
}) {
  const { t } = useTranslation();
  if (!schema) {
    return null;
  }
  return (
    <Box sx={{ mb: 3 }}>
      <MetadataFieldGroup>
        <MetadataField
          label={t("archive.schema.field.name")}
          value={schema.name ?? ""}
        />
        <MetadataField
          label={t("archive.schema.field.description")}
          value={schema.description ?? ""}
        />
      </MetadataFieldGroup>
    </Box>
  );
}
