/** A component's contract in words, from its definition. The docs show it too. */
import { defaultCatalog, describeSchema, type SchemaInfo } from "@parergon/react";

export const ROLES = [
  { id: "text", label: "Text" },
  { id: "layout", label: "Layout" },
  { id: "data", label: "Data" },
  { id: "interactive", label: "Input" },
  { id: "media", label: "Media" },
  { id: "planning", label: "Planning" },
] as const;

export type Definition = (typeof defaultCatalog)[string]["definition"];

/** A schema as a short TypeScript-like type. */
export function typeLabel(info: SchemaInfo, depth = 0): string {
  switch (info.kind) {
    case "nullable-number":
      return "number | null";
    case "literal":
      return info.values.map((v) => (typeof v === "string" ? `"${v}"` : String(v))).join(" | ");
    case "array": {
      const item = typeLabel(info.item, depth + 1);
      return info.item.kind === "literal" || info.item.kind === "nullable-number" ? `(${item})[]` : `${item}[]`;
    }
    case "object": {
      if (depth > 0) return `{ ${Object.entries(info.shape).map(([k, v]) => `${k}${v.optional ? "?" : ""}`).join(", ")} }`;
      return "object";
    }
    default:
      return info.kind;
  }
}

export interface PropRow {
  readonly name: string;
  readonly type: string;
  readonly required: boolean;
  readonly binding: "must" | "may" | undefined;
}

export function propRows(def: Definition): PropRow[] | undefined {
  const info = describeSchema(def.props);
  if (!info || info.kind !== "object") return undefined;
  const bindable = def.bindable === "*" ? undefined : new Set(def.bindable ?? []);
  const must = new Set([...(def.requiresBinding ?? []), ...(def.requiresBindings ?? [])]);
  return Object.entries(info.shape).map(([name, v]) => ({
    name,
    type: typeLabel(v, 1),
    required: !v.optional,
    binding: must.has(name) ? "must" : def.bindable === "*" || bindable?.has(name) ? "may" : undefined,
  }));
}

export const list = (xs: readonly string[] | undefined) => (xs && xs.length > 0 ? xs.join(", ") : undefined);

export function childrenLabel(def: Definition): string {
  const c = def.children ?? "none";
  if (c === "none") return "None (a leaf)";
  if (c === "any") return "Any component";
  return c.join(", ");
}
