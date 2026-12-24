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

/** `T` is what a value that passed is; `Optional` whether an object may leave it out. */
export interface Schema<T = unknown, Optional extends boolean = boolean> extends StandardSchemaV1<T> {
  readonly check: Check;
  readonly isOptional: Optional;
  readonly info: SchemaInfo;
  optional(): Schema<T, true>;
}

type Shape = { readonly [key: string]: Schema };
type TypeOf<S> = S extends Schema<infer T> ? T : never;
type OptionalKeys<S extends Shape> = { [K in keyof S]: S[K] extends Schema<unknown, false> ? never : K }[keyof S];
type Flat<T> = { [K in keyof T]: T[K] };
type ObjectOf<S extends Shape> = Flat<{ readonly [K in Exclude<keyof S, OptionalKeys<S>>]: TypeOf<S[K]> } & { readonly [K in OptionalKeys<S>]?: TypeOf<S[K]> | undefined }>;

function make<T, O extends boolean = false>(check: Check, info: SchemaInfo, isOptional = false as O): Schema<T, O> {
  const schema: Schema<T, O> = {
    check,
    isOptional,
    info,
    optional: () => make<T, true>(check, info, true),
    "~standard": {
      version: 1,
      vendor: "parergon",
      validate(value: unknown) {
        const issues: StandardSchemaV1.Issue[] = [];
        check(value, [], issues);
        return issues.length > 0 ? { issues } : { value: value as T };
      },
    },
  };
  return schema;
}

const typed = <T>(name: string, test: (v: unknown) => boolean, info: SchemaInfo) =>
  make<T>((value, path, issues) => {
    if (!test(value)) issues.push({ message: `expected ${name}`, path: [...path] });
  }, info);

export const s = {
  string: () => typed<string>("string", (v) => typeof v === "string", { kind: "string" }),
  number: () => typed<number>("number", (v) => typeof v === "number" && Number.isFinite(v), { kind: "number" }),
  /** A bound number that may legitimately be null (value state "null"). */
  nullableNumber: () => typed<number | null>("number or null", (v) => v === null || (typeof v === "number" && Number.isFinite(v)), { kind: "nullable-number" }),
  boolean: () => typed<boolean>("boolean", (v) => typeof v === "boolean", { kind: "boolean" }),
  any: () => make<unknown>(() => undefined, { kind: "any" }),
  literal: <const T extends string | number>(...values: readonly T[]) => typed<T>(values.join(" | "), (v) => values.includes(v as T), { kind: "literal", values }),
  array: <T>(item: Schema<T>) =>
    make<readonly T[]>((value, path, issues) => {
      if (!Array.isArray(value)) {
        issues.push({ message: "expected array", path: [...path] });
        return;
      }
      value.forEach((v, i) => item.check(v, [...path, i], issues));
    }, { kind: "array", item: item.info }),
  object: <S extends Shape>(shape: S) =>
    make<ObjectOf<S>>((value, path, issues) => {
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
