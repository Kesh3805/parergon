import { createRegistry, type ComponentDefinition, type StandardSchemaV1 } from "../src/index.js";

/** Minimal Standard Schema for tests: required/optional typed fields on a plain object. */
export function objectSchema(fields: Record<string, { type: "string" | "number" | "boolean" | "any"; optional?: boolean }>): StandardSchemaV1 {
  return {
    "~standard": {
      version: 1,
      vendor: "parergon-test",
      validate(value: unknown) {
        if (typeof value !== "object" || value === null) return { issues: [{ message: "expected object" }] };
        const record = value as Record<string, unknown>;
        const issues: { message: string; path: string[] }[] = [];
        for (const [key, spec] of Object.entries(fields)) {
          const v = record[key];
          if (v === undefined) {
            if (!spec.optional) issues.push({ message: "required", path: [key] });
          } else if (spec.type !== "any" && typeof v !== spec.type) {
            issues.push({ message: `expected ${spec.type}`, path: [key] });
          }
        }
        return issues.length > 0 ? { issues } : { value };
      },
    },
  };
}

export const asyncSchema: StandardSchemaV1 = {
  "~standard": { version: 1, vendor: "parergon-test", validate: async (value: unknown) => ({ value }) },
};

export const definitions: ComponentDefinition[] = [
  { type: "Stack", role: "layout", children: "any" },
  { type: "Grid", role: "layout", children: ["Kpi", "Text"] },
  { type: "Text", role: "text", props: objectSchema({ text: { type: "string" } }), bindable: ["text"] },
  {
    type: "Kpi",
    role: "data",
    props: objectSchema({ label: { type: "string" }, value: { type: "number" }, unit: { type: "string", optional: true } }),
    bindable: ["value", "unit"],
    requiresBinding: ["value"],
  },
  { type: "Image", role: "media", props: objectSchema({ src: { type: "any" }, alt: { type: "string" } }), urlProps: ["src"], bindable: ["src"], allowBoundUrl: true },
  { type: "Link", role: "text", props: objectSchema({ href: { type: "string" }, label: { type: "string" } }), urlProps: ["href"] },
  { type: "Button", role: "interactive", props: objectSchema({ label: { type: "string" }, onPress: { type: "any" } }), actionProps: ["onPress"] },
  { type: "Slow", props: asyncSchema },
];

export const registry = createRegistry(definitions);
export const policy = { actions: ["select_option"] } as const;

let seqs = new Map<string, number>();
export function resetSeq(): void {
  seqs = new Map();
}

/** Builds an event with an auto-incrementing seq per (messageId, streamId). */
export function ev(type: string, body: Record<string, unknown> = {}, messageId = "m1", streamId = "s1"): Record<string, unknown> {
  const key = `${messageId}|${streamId}`;
  const seq = seqs.get(key) ?? 0;
  seqs.set(key, seq + 1);
  return { v: 1, type, messageId, streamId, seq, ...body };
}

export function kpiSurface(revision = 0): Record<string, unknown> {
  return {
    id: "dash",
    revision,
    rootId: "root",
    nodes: {
      root: { id: "root", type: "Grid", props: {}, children: ["rev"] },
      rev: { id: "rev", type: "Kpi", props: { label: "Monthly revenue", value: { path: "/metrics/revenue" }, unit: "USD" } },
    },
  };
}
