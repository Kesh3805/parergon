/**
 * A tiny Standard Schema builder for the built-in catalog, so the catalog needs no validation
 * library. Hosts may use Zod/Valibot/ArkType for their own components.
 */
import type { StandardSchemaV1 } from "../registry/index.js";

type Check = (value: unknown, path: (string | number)[], issues: StandardSchemaV1.Issue[]) => void;

/** What a schema accepts, readable by tools such as the Studio catalog. */
export type SchemaInfo =
  | { readonly kind: "string" | "number" | "nullable-number" | "boolean" | "any" }
  | { readonly kind: "literal"; readonly values: readonly (string | number)[] }
  | { readonly kind: "array"; readonly item: SchemaInfo }
  | { readonly kind: "object"; readonly shape: { readonly [key: string]: SchemaInfo & { readonly optional: boolean } } };

export interface Schema extends StandardSchemaV1 {
  readonly check: Check;
  readonly isOptional: boolean;
  readonly info: SchemaInfo;
  optional(): Schema;
}

function make(check: Check, info: SchemaInfo, isOptional = false): Schema {
  const schema: Schema = {
    check,
    isOptional,
    info,
    optional: () => make(check, info, true),
    "~standard": {
      version: 1,
      vendor: "parergon",
      validate(value: unknown) {
        const issues: StandardSchemaV1.Issue[] = [];
        check(value, [], issues);
        return issues.length > 0 ? { issues } : { value };
      },
    },
  };
  return schema;
}

const typed = (name: string, test: (v: unknown) => boolean, info: SchemaInfo): Schema =>
  make((value, path, issues) => {
    if (!test(value)) issues.push({ message: `expected ${name}`, path: [...path] });
  }, info);

export const s = {
  string: () => typed("string", (v) => typeof v === "string", { kind: "string" }),
  number: () => typed("number", (v) => typeof v === "number" && Number.isFinite(v), { kind: "number" }),
  /** A bound number that may legitimately be null (value state "null"). */
  nullableNumber: () => typed("number or null", (v) => v === null || (typeof v === "number" && Number.isFinite(v)), { kind: "nullable-number" }),
  boolean: () => typed("boolean", (v) => typeof v === "boolean", { kind: "boolean" }),
  any: () => make(() => undefined, { kind: "any" }),
  literal: <T extends string | number>(...values: readonly T[]) => typed(values.join(" | "), (v) => values.includes(v as T), { kind: "literal", values }),
  array: (item: Schema) =>
    make((value, path, issues) => {
      if (!Array.isArray(value)) {
        issues.push({ message: "expected array", path: [...path] });
        return;
      }
      value.forEach((v, i) => item.check(v, [...path, i], issues));
    }, { kind: "array", item: item.info }),
  object: (shape: { readonly [key: string]: Schema }) =>
    make((value, path, issues) => {
      if (typeof value !== "object" || value === null || Array.isArray(value)) {
        issues.push({ message: "expected object", path: [...path] });
        return;
      }
      const record = value as Record<string, unknown>;
      for (const [key, schema] of Object.entries(shape)) {
        const v = record[key];
        if (v === undefined) {
          if (!schema.isOptional) issues.push({ message: "required", path: [...path, key] });
        } else schema.check(v, [...path, key], issues);
      }
    }, { kind: "object", shape: Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, { ...v.info, optional: v.isOptional }])) }),
};

export const actionRef = () => s.object({ action: s.string(), payload: s.any().optional() });

/** A schema's shape when it was built with `s`; undefined for Zod, Valibot and other libraries. */
export function describeSchema(schema: unknown): SchemaInfo | undefined {
  const info = (schema as { info?: unknown } | null | undefined)?.info;
  return typeof info === "object" && info !== null && "kind" in info ? (info as SchemaInfo) : undefined;
}
