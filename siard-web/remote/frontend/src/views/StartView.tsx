import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useTranslation } from "react-i18next";

// The remote app's own start screen (remote web app design D4); opening archives follows in its
// own change, so the action is shown disabled until then.
export default function StartView() {
  const { t } = useTranslation();
  return (
    <Container sx={{ py: 6 }}>
      <Stack spacing={4} sx={{ alignItems: "flex-start" }}>
        <Typography variant="h4" component="h1">
          SIARD Suite
        </Typography>
        <Button variant="contained" disabled>
          {t("remoteStart.openArchive")}
        </Button>
      </Stack>
    </Container>
  );
}
