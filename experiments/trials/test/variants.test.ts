import { defaultCatalog } from "@parergon/react";
import { extraCatalog } from "@parergon/react/extras";
import type { Surface } from "@parergon/core";
import { describe, expect, it } from "vitest";
import { canonical, differences, factsOf, replay, REWRITES, variantsOf, type Focus, type VariantOptions } from "../src/index.js";

const catalog = { ...defaultCatalog, ...extraCatalog };
const one = (type: string, props: object): Surface => ({ id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type, props: props as never } } });
const rows = { path: "/rows" };
const months = { rows: [["2026-01", 41], ["2026-02", 38], ["2026-03", null], ["2026-04", 47]].map(([month, sales]) => ({ month, sales })) };
const shops = { rows: [["North", 41, 30], ["South", 38, 35], ["East", 52, 60]].map(([name, sales, cost]) => ({ name, sales, cost })) };
const line = one("LineChart", { title: "Sales by month", data: rows, x: "month", y: ["sales"], unit: "USD" });
const bars = one("BarChart", { title: "Sales by shop", data: rows, x: "name", y: ["sales"], unit: "USD" });
const pairs = one("BarChart", { title: "Sales and cost", data: rows, x: "name", y: ["sales", "cost"], unit: "USD" });
const table = one("Table", { caption: "Shops", rows, columns: [{ key: "name", label: "Shop" }, { key: "sales", label: "Sales", unit: "USD" }, { key: "cost", label: "Cost", unit: "USD" }] });
const focus: Focus = { by: "sales", pick: "max" };
const made = (surface: Surface, data: object, more: Partial<VariantOptions> = {}) => variantsOf(surface, { catalog, data, ...more });
const names = async (surface: Surface, data: object, more?: Partial<VariantOptions>) => (await made(surface, data, more)).others.map((v) => v.decision.steps.map((s) => s.rewrite).join(" > "));
const why = async (surface: Surface, data: object, rewrite: string, more?: Partial<VariantOptions>) => (await made(surface, data, more)).refused.find((r) => r.rewrite === rewrite)?.why;

describe("variantsOf", () => {
  it("makes the layouts that fit, one change each", async () => {
    expect(await names(line, months)).toEqual(["line-to-bars", "chart-to-table"]);
    expect(await names(bars, shops, { focus })).toEqual(["chart-to-table", "in-order", "bars-to-donut", "pick-first"]);
    expect(await names(pairs, shops)).toEqual(["chart-to-table", "side-by-side"]);
    expect(await names(table, shops, { focus })).toEqual(["table-to-bars", "in-order", "pick-first"]);
  });

  it("says why it did not make the others", async () => {
    expect(await why(bars, shops, "bars-to-line")).toContain("something between one name and the next");
    expect(await why(bars, shops, "in-order")).toContain("Nobody said");
    expect(await why(one("BarChart", { ...line.nodes["n"]!.props }), months, "in-order", { focus })).toContain("in order of time");
    expect(await why(pairs, { rows: [...shops.rows, { name: "West", sales: 3 }] }, "side-by-side")).toContain("lacks one of the two");
    expect(await why(bars, { rows: [...shops.rows, { name: "West", sales: -3 }] }, "bars-to-donut")).toContain("below zero");
    expect(await why(line, { rows: Array.from({ length: 30 }, (_, i) => ({ month: `2026-03-${String(i + 1).padStart(2, "0")}`, sales: i })) }, "line-to-bars")).toContain("24");
    expect(await why(one("LineChart", { title: "T", data: rows, x: "t", y: ["v"] }), { rows: [0.5, 0.9, 1.7].map((t) => ({ t, v: t * t })) }, "line-to-bars")).toContain("not separate");
    expect(await why(one("Table", { caption: "T", rows, columns: [{ key: "name", label: "Shop" }, { key: "sales", label: "Sales", unit: "USD" }, { key: "cost", label: "On time", unit: "%" }] }), shops, "table-to-bars")).toContain("different units");
  });

  it("ranks and picks only by what the reader was shown", async () => {
    const paid = { rows: shops.rows.map((r, i) => ({ ...r, salary: 91000 + i })) };
    const hidden = { focus: { by: "salary", pick: "max" } as const };
    expect(await names(bars, paid, hidden)).toEqual(["chart-to-table", "bars-to-donut"]);
    expect(await why(bars, paid, "pick-first", hidden)).toContain("not shown here");
    expect(await why(bars, paid, "in-order", hidden)).toContain("not shown here");
  });

  it("does not write names or figures another way", async () => {
    const trip = one("Table", { caption: "Runs", rows, columns: [{ key: "km", label: "Distance", unit: "km" }, { key: "min", label: "Time", unit: "min" }] });
    const runs = { rows: [{ km: 5, min: 25 }, { km: 10, min: 54 }] };
    expect(await why(trip, runs, "table-to-bars")).toContain("have a unit");
    const bare = one("BarChart", { title: "Runs", data: rows, x: "km", y: ["min"], unit: "min" });
    expect(differences(factsOf(trip, runs), factsOf(bare, runs))).not.toEqual([]);
    const years = { rows: [2022, 2023, 2024].map((period) => ({ period, sales: period / 2 })) };
    expect(await why(one("LineChart", { title: "T", data: rows, x: "period", y: ["sales"] }), years, "chart-to-table")).toContain("numbers");
    const near = { rows: [12350, 12400, 20000].map((sales, i) => ({ name: "ABC"[i], sales })) };
    expect(await why(bars, near, "bars-to-donut")).toContain("read the same");
  });

  it("knows months by their names", async () => {
    const named = { rows: ["Jan", "Feb", "Mar", "Apr"].map((month, i) => ({ month, sales: [4, 9, 2, 7][i] })) };
    const chart = one("BarChart", { title: "Sales", data: rows, x: "month", y: ["sales"] });
    expect(await names(chart, named, { focus })).toEqual(["bars-to-line", "chart-to-table"]);
    expect(await why(chart, named, "in-order", { focus })).toContain("in order of time");
  });

  it("gives nothing for an answer that may not be shown", async () => {
    const mixed = { rows: [{ name: "North", sales: 4, currency: "USD" }, { name: "South", sales: 5, currency: "EUR" }] };
    expect(await made(bars, mixed)).toMatchObject({ root: undefined, others: [], problems: [expect.stringContaining("more than one currency")] });
    expect((await made(one("Kpi", { label: "Sales", value: 12 }), {})).problems).not.toEqual([]);
  });

  it("goes deeper when asked, keeps within the limit, and comes to each layout once", async () => {
    const deep = await made(bars, shops, { focus, depth: 4, max: 9 });
    expect(deep.others.length).toBe(9);
    expect(deep.refused.some((r) => r.why.includes("already 9"))).toBe(true);
    const all = await made(bars, shops, { focus, depth: 6, max: 500 });
    expect(new Set(all.others.map((v) => canonical(v.surface))).size).toBe(all.others.length);
    expect(all.others.length).toBeLessThan(120);
    // Bars to table and back is where it began, and is not a new layout.
    expect(all.others.map((v) => v.decision.id)).not.toContain(all.root!.decision.id);
  });

  it("gives the same layouts, records and refusals every time, and whatever the parts are called", async () => {
    const twice = await Promise.all([made(bars, shops, { focus, depth: 3 }), made(bars, shops, { focus, depth: 3 })]);
    expect(JSON.stringify(twice[0])).toBe(JSON.stringify(twice[1]));
    const renamed: Surface = { id: "other", revision: 7, rootId: "x", nodes: { x: { ...bars.nodes["n"]!, id: "x" } } };
    expect((await made(renamed, shops)).root!.decision.id).toBe((await made(bars, shops)).root!.decision.id);
    expect((await made(one("BarChart", { ...bars.nodes["n"]!.props, title: "Cost by shop" }), shops)).root!.decision.id).not.toBe(twice[0].root!.decision.id);
  });

  it("changes one part and leaves the others, inside a group too", async () => {
    const both: Surface = { id: "s", revision: 0, rootId: "g", nodes: { g: { id: "g", type: "Stack", props: {}, children: ["n", "h", "m"] }, n: bars.nodes["n"]!, h: { id: "h", type: "Callout", props: { tone: "info", text: "Read this first." } }, m: { id: "m", type: "Markdown", props: { text: "Sample data." } } } };
    const { others, problems } = await made(both, shops, { focus });
    expect(problems).toEqual([]);
    expect(others.length).toBe(4);
    for (const { surface } of others) expect(surface.nodes["m"]).toEqual(both.nodes["m"]);
    const first = others.find((v) => v.decision.steps[0]!.rewrite === "pick-first")!;
    expect(first.decision.layout.map((l) => l.type)).toEqual(["Stack", "Stack", "Verdict", "BarChart", "Callout", "Markdown"]);
  });
});

describe("the record", () => {
  it("makes the layout again, and nothing else", async () => {
    const options = { catalog, data: shops, focus };
    for (const v of (await variantsOf(bars, { ...options, depth: 3 })).others) expect((await replay(bars, v.decision, options))?.surface).toEqual(v.surface);
    const { decision } = (await variantsOf(bars, options)).others[0]!;
    expect(await replay(pairs, decision, options)).toBeUndefined();
    expect(await replay(bars, { ...decision, id: "0".repeat(64) }, options)).toBeUndefined();
    expect(await replay(bars, { ...decision, steps: [{ rewrite: "chart-to-table", version: 2, part: 0 }] }, options)).toBeUndefined();
    expect(await replay(bars, { ...decision, version: 2 as never }, options)).toBeUndefined();
  });

  it("holds nothing of what the answer says", async () => {
    const secret = { rows: [{ name: "Zanzibar", sales: 918273 }, { name: "Quetzal", sales: 564738 }] };
    const { root, others, refused } = await made(one("BarChart", { title: "Merger targets", data: { path: "/rows", pipe: [{ filter: { field: "name", ne: "Codename" } }] }, x: "name", y: ["sales"] }), secret, { focus, depth: 3, words: { "/rows/name": ["Codename"] } });
    const kept = JSON.stringify([root!.decision, others.map((v) => v.decision), refused]);
    expect(others.length).toBeGreaterThan(3);
    expect(kept).not.toMatch(/Zanzibar|Quetzal|918273|564738|Merger|Codename|sales|"name"|rows"?:"?\/|\/rows/);
  });
});

describe("differences", () => {
  const facts = (surface: Surface, data: object) => factsOf(surface, data);
  const change = (props: object, type = "BarChart") => one(type, { ...bars.nodes["n"]!.props, ...props });
  const from = facts(bars, shops);

  it("does not take the word of whoever made the layout", () => {
    const lies: [string, Surface, object?][] = [
      ["the top two", change({ data: { path: "/rows", pipe: [{ limit: 2 }] } })],
      ["some of the rows", change({ data: { path: "/rows", pipe: [{ filter: { field: "name", ne: "East" } }] } })],
      ["another field", change({ y: ["cost"] })],
      ["one field more", change({ y: ["sales", "cost"] })],
      ["another unit", change({ unit: "EUR" })],
      ["no unit", one("BarChart", { title: "Sales by shop", data: rows, x: "name", y: ["sales"] })],
      ["another title", change({ title: "Profit by shop" })],
      ["another name for a field", change({ labels: ["Profit"] })],
      ["other figures", bars, { rows: shops.rows.map((r) => ({ ...r, sales: r.sales as number + 1 })) }],
      ["figures swapped between rows", bars, { rows: shops.rows.map((r, i) => ({ ...r, sales: shops.rows[(i + 1) % 3]!.sales })) }],
      ["a row twice", bars, { rows: [...shops.rows, shops.rows[0]] }],
      ["nothing", one("Stack", {})],
      ["a total in place of the rows", one("Kpi", { label: "Sales by shop", value: { path: "/rows", pipe: [{ sum: "sales" }] } })],
    ];
    for (const [what, surface, data] of lies) expect(differences(from, facts(surface, data ?? shops)), what).not.toEqual([]);
    expect(differences(from, facts(bars, shops))).toEqual([]);
  });

  it("tells nothing from zero", () => {
    const zeroed = { rows: months.rows.map((r) => ({ ...r, sales: r.sales ?? 0 })) };
    expect(differences(facts(line, months), facts(line, zeroed))).not.toEqual([]);
    const without = { rows: months.rows.map((r) => (r.sales === null ? { month: r.month } : r)) };
    expect(differences(facts(line, months), facts(line, without as object))).toEqual([]);
  });

  it("wants a new order, a pick or a share to be declared, and never breaks the order of time", () => {
    const sorted = change({ data: { path: "/rows", pipe: [{ sort: { field: "sales", dir: "desc" } }] } });
    expect(differences(from, facts(sorted, shops))).toEqual([expect.stringContaining("another order")]);
    expect(differences(from, facts(sorted, shops), { reorders: true })).toEqual([]);
    const late = one("LineChart", { ...line.nodes["n"]!.props, data: { path: "/rows", pipe: [{ sort: { field: "month", dir: "desc" } }] } });
    expect(differences(facts(line, months), facts(late, months), { reorders: true })).toEqual([expect.stringContaining("order of time")]);
    const donut = one("DonutChart", { title: "Sales by shop", data: rows, label: "name", value: "sales", unit: "USD" });
    expect(differences(from, facts(donut, shops))).toEqual([expect.stringContaining("adds a share and a total")]);
  });

  it("says nothing of the data in what it finds", () => {
    expect(differences(from, facts(change({ y: ["cost"] }), shops)).join(" ")).not.toMatch(/North|South|East|41|sales|cost/);
  });

  it("does not let a pick say what the first layout does not", () => {
    const pick = (props: object): Surface => ({ id: "s", revision: 0, rootId: "g", nodes: { g: { id: "g", type: "Stack", props: {}, children: ["v", "n"] }, v: { id: "v", type: "Verdict", props: { label: "Highest sales", data: rows, name: "name", by: "sales", pick: "max", unit: "USD", ...props } as never }, n: bars.nodes["n"]! } });
    const said = (props: object) => differences(from, facts(pick(props), shops), { adds: ["pick"] });
    expect(said({})).toEqual([]);
    for (const props of [{ by: "cost", label: "Highest cost" }, { label: "Best shop in the country" }, { label: "Lowest sales" }, { pick: "min" }, { unit: "EUR" }, { data: [{ name: "Ghost", sales: 99999 }] }]) expect(said(props), JSON.stringify(props)).toEqual([expect.stringContaining("picks something out")]);
  });

  it("gives every rewrite words for a person", () => {
    expect(new Set(REWRITES.map((r) => r.id)).size).toBe(REWRITES.length);
    for (const r of REWRITES) expect(r.says).toMatch(/^[A-Z].{10,60}$/);
  });
});
