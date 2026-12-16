/** A metadata value as text: empty when missing, otherwise as stored. */
export function displayValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value);
}

/** The entries with each field as shown, so the grid's filter matches what the user sees. */
export function displayed(
  entries: object[] | undefined,
): Record<string, string>[] | undefined {
  return entries?.map((entry) =>
    Object.fromEntries(
      Object.entries(entry).map(([field, value]) => [
        field,
        displayValue(value),
      ]),
    ),
  );
}
