/**
 * Standard Schema v1 interface, copied per the spec's guidance so core has no dependency.
 * Source: https://github.com/standard-schema/standard-schema (MIT).
 */
export interface StandardSchemaV1<Input = unknown, Output = Input> {
  readonly "~standard": StandardSchemaV1.Props<Input, Output>;
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export declare namespace StandardSchemaV1 {
  export interface Props<Input = unknown, Output = Input> {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown, options?: Options) => Result<Output> | Promise<Result<Output>>;
    readonly types?: Types<Input, Output> | undefined;
  }
  export interface Options {
    readonly libraryOptions?: Record<string, unknown> | undefined;
  }
  export type Result<Output> = SuccessResult<Output> | FailureResult;
  export interface SuccessResult<Output> {
    readonly value: Output;
    readonly issues?: undefined;
  }
  export interface FailureResult {
    readonly issues: ReadonlyArray<Issue>;
  }
  export interface Issue {
    readonly message: string;
    readonly path?: ReadonlyArray<PropertyKey | PathSegment> | undefined;
  }
  export interface PathSegment {
    readonly key: PropertyKey;
  }
  export interface Types<Input = unknown, Output = Input> {
    readonly input: Input;
    readonly output: Output;
  }
  export type InferInput<Schema extends StandardSchemaV1> = NonNullable<Schema["~standard"]["types"]>["input"];
  export type InferOutput<Schema extends StandardSchemaV1> = NonNullable<Schema["~standard"]["types"]>["output"];
}

export type SchemaCheck = { readonly ok: true } | { readonly ok: false; readonly async: boolean; readonly issues: readonly string[]; readonly props: readonly string[] };

const keyOf = (p: PropertyKey | StandardSchemaV1.PathSegment | undefined) => (typeof p === "object" && p !== null ? p.key : p);

/**
 * Pass/fail validation only. The schema's (possibly transformed) output is discarded so
 * schemas can never alter grounded values (external review R7). Async schemas are rejected.
 */
export function checkSchema(schema: StandardSchemaV1, value: unknown): SchemaCheck {
  const result = schema["~standard"].validate(value);
  if (typeof (result as Promise<unknown>)?.then === "function") {
    // Avoid an unhandled rejection from the discarded promise.
    (result as Promise<unknown>).then(undefined, () => undefined);
    return { ok: false, async: true, issues: ["schema validation is asynchronous"], props: [] };
  }
  const sync = result as StandardSchemaV1.Result<unknown>;
  if (sync.issues) {
    return {
      ok: false,
      async: false,
      // Names only, and only plain ones: anything else could quote a value.
      props: [...new Set(sync.issues.map((issue) => String(keyOf(issue.path?.[0]))))].filter((name) => /^\w{1,40}$/.test(name)),
      issues: sync.issues.map((issue) => {
        const path = issue.path?.map((p) => String(keyOf(p))).join(".");
        return path ? `${path}: ${issue.message}` : issue.message;
      }),
    };
  }
  return { ok: true };
}
