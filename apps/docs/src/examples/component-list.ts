import { defaultCatalog, describeSchema, type Catalog, type SchemaInfo } from "@parergon/react";

const typeOf = (info: SchemaInfo): string => {
  if (info.kind === "literal") return info.values.map((v) => JSON.stringify(v)).join(" | ");
  if (info.kind === "array") return `${typeOf(info.item)}[]`;
  if (info.kind === "object") return `{ ${Object.entries(info.shape).map(([k, v]) => `${k}${v.optional ? "?" : ""}: ${typeOf(v)}`).join(", ")} }`;
  return info.kind === "nullable-number" ? "number | null" : info.kind;
};

/** One line per component: its props, and which of them must point at data. */
export function componentList(catalog: Catalog = defaultCatalog): string {
  return Object.values(catalog)
    .map(({ definition: d }) => {
      const info = describeSchema(d.props);
      const bind = d.requiresBinding?.length ? ` Must bind: ${d.requiresBinding.join(", ")}.` : "";
      return `${d.type} ${info ? typeOf(info) : ""}${d.children && d.children !== "none" ? " Has children." : ""}${bind}`;
    })
    .join("\n");
}
