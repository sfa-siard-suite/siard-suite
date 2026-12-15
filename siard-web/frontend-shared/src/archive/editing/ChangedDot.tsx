import Box from "@mui/material/Box";
import { useTranslation } from "react-i18next";

/** The "changed" dot after a changed field's label or a tree entry with changes below it (design D9). */
export function ChangedDot() {
  const { t } = useTranslation();
  return (
    <Box
      component="span"
      role="img"
      aria-label={t("archive.edit.changed")}
      sx={{
        display: "inline-block",
        width: 8,
        height: 8,
        ml: 0.75,
        borderRadius: "50%",
        bgcolor: "primary.main",
        verticalAlign: "middle",
        flexShrink: 0,
      }}
    />
  );
}
