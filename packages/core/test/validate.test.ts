import { describe, expect, it } from "vitest";
import { checkUrl, createRegistry, DEFAULT_LIMITS, RegistryError, validateSurface, type Surface, type ValidationContext } from "../src/index.js";
import { policy, registry } from "./helpers.js";

const ctx: ValidationContext = { limits: DEFAULT_LIMITS, registry, policy, allowStaged: false };
const codes = (s: unknown, c: ValidationContext = ctx) => validateSurface(s as Surface, c).diagnostics.filter((d) => d.severity === "error").map((d) => d.code);

function surface(nodes: Record<string, unknown>, rootId = "root"): unknown {
  return { id: "s", revision: 0, rootId, nodes };
}
const text = (id: string, extra: Record<string, unknown> = {}) => ({ id, type: "Text", props: { text: "hi" }, ...extra });

describe("graph validation (S7)", () => {
  it("accepts a valid tree", () => {
    const result = validateSurface(surface({ root: { id: "root", type: "Stack", props: {}, children: ["a"] }, a: text("a") }) as Surface, ctx);
    expect(result.ok).toBe(true);
    expect([...result.reachable].sort()).toEqual(["a", "root"]);
  });

  it("rejects missing root, dangling children, self and longer cycles", () => {
    expect(codes(surface({ a: text("a") }))).toContain("surface.root-missing");
    expect(codes(surface({ root: { id: "root", type: "Stack", props: {}, children: ["ghost"] } }))).toContain("surface.dangling-child");
    expect(codes(surface({ root: { id: "root", type: "Stack", props: {}, children: ["root"] } }))).toContain("surface.cycle");
    expect(
      codes(surface({ root: { id: "root", type: "Stack", props: {}, children: ["a"] }, a: { id: "a", type: "Stack", props: {}, children: ["root"] } })),
    ).toContain("surface.cycle");
  });

  it("rejects cycles among detached nodes", () => {
    const nodes = {
      root: text("root"),
      a: { id: "a", type: "Stack", props: {}, children: ["b"] },
      b: { id: "b", type: "Stack", props: {}, children: ["a"] },
    };
    expect(codes(surface(nodes), { ...ctx, allowStaged: true })).toContain("surface.cycle");
  });

  it("rejects multiple parents", () => {
    const nodes = {
      root: { id: "root", type: "Stack", props: {}, children: ["a", "b"] },
      a: { id: "a", type: "Stack", props: {}, children: ["c"] },
      b: { id: "b", type: "Stack", props: {}, children: ["c"] },
      c: text("c"),
    };
    expect(codes(surface(nodes))).toContain("surface.multiple-parents");
  });

  it("stages orphans while streaming and reports them otherwise", () => {
    const nodes = { root: text("root"), loose: text("loose") };
    const streaming = validateSurface(surface(nodes) as Surface, { ...ctx, allowStaged: true });
    expect(streaming.ok).toBe(true);
    expect(streaming.orphans).toEqual(["loose"]);
    expect(streaming.diagnostics.map((d) => d.code)).toContain("surface.orphan-staged");
    expect(validateSurface(surface(nodes) as Surface, ctx).orphans).toEqual(["loose"]);
  });

  it("enforces depth, node and children budgets (T5)", () => {
    const deep: Record<string, unknown> = {};
    for (let i = 0; i < 20; i++) deep[`n${i}`] = { id: `n${i}`, type: "Stack", props: {}, children: i < 19 ? [`n${i + 1}`] : [] };
    expect(codes(surface(deep, "n0"))).toContain("surface.too-deep");
    const many: Record<string, unknown> = { root: { id: "root", type: "Stack", props: {}, children: [] } };
    for (let i = 0; i < 10; i++) many[`t${i}`] = text(`t${i}`);
    expect(codes(surface(many), { ...ctx, limits: { ...DEFAULT_LIMITS, maxNodes: 5 } })).toContain("surface.too-many-nodes");
    const wide = { root: { id: "root", type: "Stack", props: {}, children: ["a", "b"] }, a: text("a"), b: text("b") };
    expect(codes(surface(wide), { ...ctx, limits: { ...DEFAULT_LIMITS, maxChildren: 1 } })).toContain("surface.too-many-children");
  });

  it("rejects dangerous ids", () => {
    const nodes = JSON.parse('{"root": {"id":"root","type":"Stack","props":{},"children":["__proto__"]}, "__proto__": {"id":"__proto__","type":"Text","props":{"text":"x"}}}');
    expect(codes(surface(nodes))).toContain("node.invalid");
  });
});

describe("component and policy validation", () => {
  it("rejects unknown components and disallowed children", () => {
    expect(codes(surface({ root: { id: "root", type: "Mystery", props: {} } }))).toContain("component.unknown");
    expect(codes(surface({ root: { id: "root", type: "Text", props: { text: "x" }, children: ["a"] }, a: text("a") }))).toContain("component.child-not-permitted");
    expect(
      codes(surface({ root: { id: "root", type: "Grid", props: {}, children: ["a"] }, a: { id: "a", type: "Stack", props: {} } })),
    ).toContain("component.child-not-permitted");
  });

  it("validates literal props against the schema at commit (P06)", () => {
    expect(codes(surface({ root: { id: "root", type: "Text", props: { text: 5 } } }))).toContain("props.invalid");
    expect(codes(surface({ root: { id: "root", type: "Slow", props: {} } }))).toContain("props.async-schema");
  });

  it("enforces binding placement and required bindings (T4)", () => {
    expect(codes(surface({ root: { id: "root", type: "Kpi", props: { label: { path: "/l" }, value: { path: "/v" } } } }))).toContain("binding.not-permitted");
    expect(codes(surface({ root: { id: "root", type: "Kpi", props: { label: "Revenue", value: 4200000 } } }))).toContain("binding.required");
    expect(codes(surface({ root: { id: "root", type: "Kpi", props: { label: "Revenue", value: { path: "bad" } } } }))).toContain("binding.invalid-pointer");
    expect(codes(surface({ root: { id: "root", type: "Kpi", props: { label: "Revenue", value: { path: "/v" } } } }))).toEqual([]);
  });

  it("checks URLs only in declared URL props (R4)", () => {
    const link = (href: string) => surface({ root: { id: "root", type: "Link", props: { href, label: "x" } } });
    expect(codes(link("https://example.com"))).toEqual([]);
    expect(codes(link("javascript:alert(1)"))).toContain("url.unsafe");
    expect(codes(link(" \tjava\nscript:alert(1)"))).toContain("url.unsafe");
    expect(codes(link("//evil.example"))).toContain("url.unsafe");
    // Prose mentioning "javascript:" in a text prop is fine.
    expect(codes(surface({ root: { id: "root", type: "Text", props: { text: "javascript: a language" } } }))).toEqual([]);
  });

  it("forbids binding host data into URLs unless explicitly allowed (R5)", () => {
    const img = surface({ root: { id: "root", type: "Image", props: { src: { path: "/img" }, alt: "chart" } } });
    expect(codes(img)).toContain("url.bound-not-permitted");
    expect(codes(img, { ...ctx, policy: { ...policy, url: { origins: ["https://cdn.example.com"] } } })).toEqual([]);
  });

  it("requires registered actions (T3)", () => {
    const button = (action: string) => surface({ root: { id: "root", type: "Button", props: { label: "Go", onPress: { action } } } });
    expect(codes(button("select_option"))).toEqual([]);
    expect(codes(button("delete_account"))).toContain("action.unknown");
    expect(codes(surface({ root: { id: "root", type: "Button", props: { label: "Go", onPress: "https://x" } } }))).toContain("action.invalid");
  });

  it("validates without a registry (structure only)", () => {
    const bare: ValidationContext = { limits: DEFAULT_LIMITS, allowStaged: false };
    expect(codes(surface({ root: { id: "root", type: "Anything", props: { x: { path: "/y" } }, children: ["a"] }, a: text("a") }), bare)).toEqual([]);
  });
});

describe("checkUrl", () => {
  const check = (u: string, p = {}) => checkUrl(u, p, DEFAULT_LIMITS).ok;
  it("applies protocol and origin allowlists", () => {
    expect(check("https://a.example/x")).toBe(true);
    expect(check("mailto:a@b.example")).toBe(true);
    expect(check("data:text/html,<script>")).toBe(false);
    expect(check("blob:https://a.example/1")).toBe(false);
    expect(check("vbscript:x")).toBe(false);
    expect(check("JAVASCRIPT:x")).toBe(false);
    expect(check("https://b.example", { origins: ["https://a.example"] })).toBe(false);
    expect(check("/relative")).toBe(false);
    expect(check("/relative", { allowRelative: true })).toBe(true);
    expect(check("\\\\evil.example", { allowRelative: true })).toBe(false);
    expect(check("x".repeat(5000))).toBe(false);
  });
});

describe("registry", () => {
  it("rejects bad definitions", () => {
    expect(() => createRegistry([{ type: "lower" }])).toThrow(RegistryError);
    expect(() => createRegistry([{ type: "A" }, { type: "A" }])).toThrow(RegistryError);
    expect(() => createRegistry([{ type: "A", requiresBinding: ["v"] }])).toThrow(RegistryError);
  });
});
