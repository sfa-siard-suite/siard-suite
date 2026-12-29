import Box from "@mui/material/Box";
import Button, { type ButtonProps } from "@mui/material/Button";
import type { SxProps, Theme } from "@mui/material/styles";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useTranslation } from "react-i18next";
import { ACTION_BUTTON_SIZE } from "../../theme";

/**
 * The changed-fields count and Discard, Save as and Save, for the host's bottom button row, right-aligned with Save
 * last as the main action (design D13).
 */
export function DraftActions({
  count,
  saveDisabledReason,
  saveAsDisabledReason,
  onDiscard,
  onSave,
  onSaveAs,
}: {
  count: number;
  /** Why Save cannot run, shown as its tooltip; null when it can. */
  saveDisabledReason: string | null;
  /** Why Save as cannot run; null when it can. */
  saveAsDisabledReason: string | null;
  onDiscard: () => void;
  onSave: () => void;
  /** Absent if the host app offers no Save as. */
  onSaveAs?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 2.5,
        ml: "auto",
      }}
    >
      <Typography variant="body2" color="text.secondary">
        {t("archive.edit.changedCount", { count })}
      </Typography>
      <Button variant="outlined" onClick={onDiscard} sx={ACTION_BUTTON_SIZE}>
        {t("archive.edit.discard")}
      </Button>
      {onSaveAs && (
        <ReasonedButton
          reason={saveAsDisabledReason}
          onClick={onSaveAs}
          sx={ACTION_BUTTON_SIZE}
        >
          {t("archive.edit.saveAs")}
        </ReasonedButton>
      )}
      <ReasonedButton
        reason={saveDisabledReason}
        onClick={onSave}
        variant="contained"
        sx={ACTION_BUTTON_SIZE}
      >
        {t("button.save")}
      </ReasonedButton>
    </Box>
  );
}

/**
 * A button that, while there is a reason it cannot be used, looks disabled and says why in a tooltip. It stays
 * focusable (`aria-disabled`), so the tooltip shows on hover, keyboard focus and tap (design D7). An optional
 * `tooltip` explains it while it can be used (improve-table-search D8).
 */
export function ReasonedButton({
  reason,
  tooltip,
  disabled,
  onClick,
  variant = "outlined",
  sx,
  children,
}: {
  reason: string | null;
  /** The tooltip while it can be used; none by default. */
  tooltip?: string;
  /** Not usable for a moment, without a reason to show, e.g. while a request runs. A reason takes precedence. */
  disabled?: boolean;
  onClick: () => void;
  variant?: ButtonProps["variant"];
  /** Layout only, e.g. a size; the disabled look comes from `reason`. */
  sx?: SxProps<Theme>;
  children: string;
}) {
  const button = (
    <Button
      variant={variant}
      // a disabled button gets no focus and no hover, so its tooltip could not show
      disabled={reason ? false : disabled}
      aria-disabled={reason ? true : undefined}
      onClick={reason ? undefined : onClick}
      sx={[
        ...(Array.isArray(sx) ? sx : [sx]),
        (theme) => ({
          ...(reason && {
            color: theme.palette.action.disabled,
            borderColor: theme.palette.action.disabledBackground,
            backgroundColor:
              variant === "contained"
                ? theme.palette.action.disabledBackground
                : undefined,
            boxShadow: "none",
            cursor: "default",
            "&:hover": {
              backgroundColor:
                variant === "contained"
                  ? theme.palette.action.disabledBackground
                  : "transparent",
              boxShadow: "none",
            },
          }),
        }),
      ]}
    >
      {children}
    </Button>
  );
  const title = reason ?? tooltip;
  return title ? (
    <Tooltip title={title} describeChild>
      {button}
    </Tooltip>
  ) : (
    button
  );
}
