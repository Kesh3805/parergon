/** Options for a choice: shared by the controls and loaded with the first load. */
export const isPlain = (v: unknown): v is string | number => typeof v === "string" || typeof v === "number";
/** Options are a value, or a value with a name. Anything else is left out, so one bad option never takes the rest with it. */
export function optionsOf(raw: unknown): { readonly value: string | number; readonly label: string }[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((o) => {
    const { value, label } = typeof o === "object" && o !== null ? (o as Record<string, unknown>) : { value: o, label: o };
    return isPlain(value) ? [{ value, label: String(isPlain(label) ? label : value) }] : [];
  });
}
