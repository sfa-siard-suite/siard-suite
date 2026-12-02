import { deDE, enUS, frFR, itIT } from "@mui/x-data-grid/locales";

// the grid's own (built-in) texts (pagination, loading, quick filter) in the interface language
const gridLocales = { de: deDE, fr: frFR, it: itIT, en: enUS };

export function gridLocaleText(language: string) {
  const locale = gridLocales[language as keyof typeof gridLocales] ?? enUS;
  return locale.components.MuiDataGrid.defaultProps.localeText;
}
