import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

/** Values that could not be saved, under a heading, as text that can be selected and copied. */
export function ValueList({
  title,
  values,
}: {
  title: string;
  values: { key: string; label: string; value: string }[];
}) {
  return (
    <>
      <Typography variant="h6" component="h2" sx={{ mt: 3, mb: 1 }}>
        {title}
      </Typography>
      <Box component="dl" aria-label={title} sx={{ m: 0, userSelect: "text" }}>
        {values.map(({ key, label, value }) => (
          <Box key={key} sx={{ mb: 2 }}>
            <Typography component="dt" variant="subtitle2">
              {label}
            </Typography>
            <Typography
              component="dd"
              variant="body2"
              sx={{ m: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
            >
              {value}
            </Typography>
          </Box>
        ))}
      </Box>
    </>
  );
}
