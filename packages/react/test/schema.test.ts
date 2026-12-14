import { describe, expect, it } from "vitest";
import { defaultCatalog, describeSchema } from "../src/index.js";

describe("describeSchema", () => {
  it("reads the built-in Kpi prop schema", () => {
    const info = describeSchema(defaultCatalog.Kpi!.definition.props);
    expect(info?.kind).toBe("object");
    if (info?.kind !== "object") return;
    expect(info.shape.label).toEqual({ kind: "string", optional: false });
    expect(info.shape.value).toEqual({ kind: "nullable-number", optional: true });
  });

  it("describes literals, arrays and nested objects", () => {
    const info = describeSchema(defaultCatalog.Table!.definition.props);
    if (info?.kind !== "object") throw new Error("expected object");
    const cols = info.shape.columns!;
    expect(cols.kind).toBe("array");
    if (cols.kind !== "array" || cols.item.kind !== "object") throw new Error("expected array of objects");
    expect(cols.item.shape.align).toEqual({ kind: "literal", values: ["start", "end"], optional: true });
  });

  it("describes every built-in component", () => {
    for (const [type, entry] of Object.entries(defaultCatalog)) expect(describeSchema(entry.definition.props)?.kind, type).toBe("object");
  });

  it("returns undefined for schemas from other libraries", () => {
    expect(describeSchema({ "~standard": { version: 1, vendor: "zod", validate: () => ({ value: 1 }) } })).toBeUndefined();
    expect(describeSchema(undefined)).toBeUndefined();
  });
});
