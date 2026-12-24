/**
 * React writes a brand's properties and its source lines in its own first load, where a module more costs
 * bytes; other renderers take them from core. These hold the two equal.
 */
import { computeFrame, createRegistry, type DataDescriptor, type Message } from "@parergon/core";
import { brands, brandStyle as shared } from "@parergon/core/brand";
import { sourceLines as sharedLines, SOURCE_INSIDE as sharedInside, standardDefinitions } from "@parergon/core/catalog";
import { expect, it } from "vitest";
import { brandStyle, type Brand } from "../src/brand.js";
import { SOURCE_INSIDE, sourceLines } from "../src/sources.js";

const odd: Brand = { name: "Odd", font: 'Arial"', fontDisplay: "Georgia, serif", radius: "4px;color:red", light: { background: "#fff", accentFill: "url(x)", series: ["#111", "red;", "#222", "#333", "#444", "#555", "#666"], unknown: "#fff" } as never, dark: { text: "oklch(90% 0.1 20)", controlBorder: "var(--line)" } };

it.each([...Object.values(brands), odd, { name: "Bare" }] as Brand[])("$name is written the same", (brand) => {
  expect(shared(brand)).toEqual(brandStyle(brand));
  expect(shared(undefined)).toBeUndefined();
});

const kpi = (id: string, path: string) => ({ id, type: "Kpi", props: { label: id, value: { path } } });
const nodes = { root: { id: "root", type: "Stack", props: {}, children: ["card", "c"] }, card: { id: "card", type: "Card", props: {}, children: ["a", "b"] }, a: kpi("a", "/a"), b: kpi("b", "/b"), c: kpi("c", "/c") };
const from = (path: string, source?: string, asOf?: string): DataDescriptor => ({ path, kind: "metric", ...(source ? { provenance: { source, ...(asOf ? { asOf } : {}) } } : {}) });
it.each([
  [[]],
  [[from("", "Ledger", "2026-06-30T23:30:00Z")]],
  [[from("/a", "Ledger"), from("/b", "Warehouse"), from("/c", "Ledger")]],
  [[from("", "Everything"), from("/b")]],
])("source lines are the same, %#", (descriptors) => {
  const registry = createRegistry(Object.values(standardDefinitions));
  const surface = { id: "s", revision: 0, rootId: "root", nodes };
  const message = { id: "m", status: "complete", parts: [{ type: "surface", id: "s", surface }], data: { a: 1, b: 2, c: 3 } } as unknown as Message;
  const frame = computeFrame(message, surface as never, { registry });
  expect(sharedLines(frame, registry, descriptors)).toEqual(sourceLines(frame, registry, descriptors));
  expect(sharedInside).toEqual(SOURCE_INSIDE);
});
