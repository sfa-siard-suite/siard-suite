import type { TFunction } from "i18next";

/** A metadata value as text: empty when missing, Yes/No for a boolean (design: booleans as Yes/No). */
export function displayValue(value: unknown, t: TFunction): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "boolean") {
    return t(`archive.boolean.${value}`);
  }
  return String(value);
}

/** The entries with each field as shown, so the grid's filter matches what the user sees. */
export function displayed(
  entries: object[] | undefined,
  t: TFunction,
): Record<string, string>[] | undefined {
  return entries?.map((entry) =>
    Object.fromEntries(
      Object.entries(entry).map(([field, value]) => [
        field,
        displayValue(value, t),
      ]),
    ),
  );
}
