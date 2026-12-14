/**
 * A tiny Standard Schema builder for the built-in catalog, so the catalog needs no validation
 * library. Hosts may use Zod/Valibot/ArkType for their own components.
 */
import type { StandardSchemaV1 } from "@parergon/core";

type Check = (value: unknown, path: (string | number)[], issues: StandardSchemaV1.Issue[]) => void;

export interface Schema extends StandardSchemaV1 {
  readonly check: Check;
  readonly isOptional: boolean;
  optional(): Schema;
}

function make(check: Check, isOptional = false): Schema {
  const schema: Schema = {
    check,
    isOptional,
    optional: () => make(check, true),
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

const typed = (name: string, test: (v: unknown) => boolean): Schema =>
  make((value, path, issues) => {
    if (!test(value)) issues.push({ message: `expected ${name}`, path: [...path] });
  });

export const s = {
  string: () => typed("string", (v) => typeof v === "string"),
  number: () => typed("number", (v) => typeof v === "number" && Number.isFinite(v)),
  /** A bound number that may legitimately be null (value state "null"). */
  nullableNumber: () => typed("number or null", (v) => v === null || (typeof v === "number" && Number.isFinite(v))),
  boolean: () => typed("boolean", (v) => typeof v === "boolean"),
  any: () => make(() => undefined),
  literal: <T extends string | number>(...values: readonly T[]) => typed(values.join(" | "), (v) => values.includes(v as T)),
  array: (item: Schema) =>
    make((value, path, issues) => {
      if (!Array.isArray(value)) {
        issues.push({ message: "expected array", path: [...path] });
        return;
      }
      value.forEach((v, i) => item.check(v, [...path, i], issues));
    }),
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
    }),
};

export const actionRef = () => s.object({ action: s.string(), payload: s.any().optional() });
