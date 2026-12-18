import CloseIcon from "@mui/icons-material/Close";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { TFunction } from "i18next";
import { useContext, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { coreFetchClient } from "../api/core";
import type { components } from "../api/core-schema";
import { GROUPS } from "./ArchiveMetadataView";
import { COLUMN_FIELDS } from "./ColumnViews";
import { useDraft } from "./editing/draft";
import { failureOf, ReportErrorContext } from "./errors";
import { PARAMETER_FIELDS, ROUTINE_FIELDS } from "./RoutineViews";
import { SCHEMA_LABELS } from "./SchemaFields";
import { TABLE_FIELDS, TABLE_LABELS } from "./TableViews";
import { ATTRIBUTE_FIELDS, TYPE_FIELDS } from "./TypeViews";
import { VIEW_FIELDS } from "./ViewViews";

type Hit = components["schemas"]["MetadataHitDto"];
type SearchKind = components["schemas"]["SearchKind"];
type SearchField = components["schemas"]["SearchField"];

function among<T extends string>(
  fields: readonly T[],
  field: string,
): field is T {
  return (fields as readonly string[]).includes(field);
}

/**
 * A matched field's label as its page shows it (design D2), looked up in the page's own field list: a name, which the
 * pages show only in their heading, is "Name"; a field the page does not list shows its key.
 */
export function fieldLabel(
  kind: SearchKind,
  field: SearchField,
  t: TFunction,
): string {
  if (field === "name") {
    return t("archive.metadataSearch.name");
  }
  switch (kind) {
    case "database":
      return among(GROUPS.flat(), field)
        ? t(`archive.metadata.${field}`)
        : field;
    case "schema":
      return field === "description" ? t(SCHEMA_LABELS.description) : field;
    case "table":
      return among(TABLE_FIELDS, field) ? t(TABLE_LABELS[field]) : field;
    case "view":
      return among(VIEW_FIELDS, field)
        ? t(`archive.view.field.${field}`)
        : field;
    case "column":
      return among(COLUMN_FIELDS, field)
        ? t(`archive.column.field.${field}`)
        : field;
    case "type":
      return among(TYPE_FIELDS, field)
        ? t(`archive.type.field.${field}`)
        : field;
    case "attribute":
      return among(ATTRIBUTE_FIELDS, field)
        ? t(`archive.attribute.field.${field}`)
        : field;
    case "routine":
      return among(ROUTINE_FIELDS, field)
        ? t(`archive.routine.field.${field}`)
        : field;
    case "parameter":
      return among(PARAMETER_FIELDS, field)
        ? t(`archive.parameter.field.${field}`)
        : field;
  }
}

/** The page heading a hit opens (design D7): "SIARD file" for the database, else the kind and the name. */
function title(hit: Hit, t: TFunction): string {
  return hit.kind === "database"
    ? t("archive.metadata.title")
    : `${t(`archive.kind.${hit.kind}`)} ${hit.name}`;
}

/** An outlined hit that reacts to hover, like the desktop's `search-hit-hbox`. */
const hitSx = {
  border: 2,
  borderColor: "border.pane",
  borderRadius: 1,
  mb: 1,
  "&:hover": { borderColor: "primary.main", bgcolor: "action.hover" },
} as const;

interface Result {
  q: string;
  total: number;
  hits: Hit[];
}

/**
 * The metadata search (spec archive-metadata-search, design D7): a term, the pages that contain it in tree order,
 * loaded one batch at a time with "Show more". Every request carries this window's draft (design D9).
 */
export function MetadataSearchDialog({
  archiveId,
  mountPath,
  onClose,
}: {
  archiveId: string;
  mountPath: string;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const report = useContext(ReportErrorContext);
  const { changes } = useDraft();
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  // a newer search makes a running request stale
  const generation = useRef(0);
  const field = useRef<HTMLInputElement>(null);

  async function load(q: string, previous: Result | null) {
    const current = ++generation.current;
    setLoading(true);
    try {
      const { data } = await coreFetchClient.POST(
        "/api/archives/{archiveId}/metadata/search",
        {
          params: { path: { archiveId } },
          body: {
            q,
            offset: previous?.hits.length ?? 0,
            changes: changes.map(({ path, field, value }) => ({
              path,
              field,
              value,
            })),
          },
        },
      );
      if (current !== generation.current || !data) {
        return;
      }
      setFailed(false);
      setResult({
        q,
        total: data.total,
        hits: [...(previous?.hits ?? []), ...data.hits],
      });
    } catch (error) {
      if (current !== generation.current) {
        return;
      }
      // a lost session or a closed archive replaces the browser's content, as for any other request
      if (failureOf(error) !== "load") {
        report(error);
        return;
      }
      // a failed "Show more" keeps the hits already shown
      if (!previous) {
        setResult(null);
      }
      setFailed(true);
    } finally {
      if (current === generation.current) {
        setLoading(false);
      }
    }
  }

  function open(hit: Hit) {
    onClose();
    void navigate(mountPath + hit.path.replace(/^\//, ""));
  }

  const total = result
    ? result.total === 1
      ? t("archive.metadataSearch.foundOne")
      : t("archive.metadataSearch.foundOther", {
          total: result.total.toLocaleString(i18n.language),
        })
    : null;

  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="metadata-search-title"
      // the field takes the focus once the dialog is shown, so the user can type at once
      slotProps={{ transition: { onEntered: () => field.current?.focus() } }}
    >
      <IconButton
        aria-label={t("archive.metadataSearch.close")}
        onClick={onClose}
        sx={{ position: "absolute", right: 8, top: 8 }}
      >
        <CloseIcon />
      </IconButton>
      <DialogTitle id="metadata-search-title" sx={{ pr: 7 }}>
        {t("archive.metadataSearch.title")}
      </DialogTitle>
      <DialogContent
        sx={{ display: "flex", flexDirection: "column", overflow: "hidden" }}
      >
        <Typography variant="body2" sx={{ mb: 2 }}>
          {t("archive.metadataSearch.text")}
        </Typography>
        <Box
          component="form"
          sx={{ display: "flex", gap: 1, alignItems: "center", mb: 2 }}
          onSubmit={(event) => {
            event.preventDefault();
            if (term.trim() !== "") {
              void load(term, null);
            }
          }}
        >
          <TextField
            size="small"
            fullWidth
            autoFocus
            inputRef={field}
            label={t("archive.metadataSearch.term")}
            value={term}
            onChange={(event) => setTerm(event.target.value)}
          />
          <Button
            type="submit"
            variant="outlined"
            disabled={term.trim() === ""}
          >
            {t("archive.metadataSearch.search")}
          </Button>
        </Box>
        {failed && (
          <Alert severity="error">{t("archive.contentLoadError")}</Alert>
        )}
        {result && result.total === 0 && (
          <Typography variant="body2">
            {t("archive.metadataSearch.nodata")}
          </Typography>
        )}
        {result && result.total > 0 && (
          <>
            <Typography variant="body2" sx={{ mb: 1 }}>
              {total}
            </Typography>
            <List
              dense
              aria-label={t("archive.metadataSearch.title")}
              sx={{ overflow: "auto", minHeight: 0, overflowWrap: "anywhere" }}
            >
              {result.hits.map((hit) => (
                <ListItemButton
                  key={hit.path}
                  onClick={() => open(hit)}
                  sx={hitSx}
                >
                  <ListItemText
                    // title and count in bold, the matched fields as tags, the parents small and grey:
                    // what matched and where it is look different at a glance
                    primary={
                      <Box
                        component="span"
                        sx={{
                          display: "flex",
                          flexWrap: "wrap",
                          alignItems: "center",
                          gap: 0.5,
                        }}
                      >
                        <Box
                          component="span"
                          sx={{ fontWeight: "bold", mr: 0.5 }}
                        >
                          {`${title(hit, t)} (${hit.fields.length})`}
                        </Box>
                        {hit.fields.map((field) => (
                          <Chip
                            key={field}
                            component="span"
                            size="small"
                            variant="outlined"
                            label={fieldLabel(hit.kind, field, t)}
                          />
                        ))}
                      </Box>
                    }
                    secondary={
                      hit.parents.length > 0
                        ? hit.parents.join(" › ")
                        : undefined
                    }
                    // the path keeps a little distance from the tags' borders above it
                    slotProps={{
                      secondary: {
                        variant: "caption",
                        sx: { display: "block", mt: 0.5 },
                      },
                    }}
                  />
                </ListItemButton>
              ))}
              {result.hits.length < result.total && (
                <ListItemButton
                  disabled={loading}
                  onClick={() => void load(result.q, result)}
                  sx={{ justifyContent: "center" }}
                >
                  {t("archive.metadataSearch.showMore")}
                </ListItemButton>
              )}
            </List>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
