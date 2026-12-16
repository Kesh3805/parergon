import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { DataDescriptor } from "@parergon/core";
import { ParergonMessage, ParergonProvider } from "../src/index.js";

const data = { revenue: 10, orders: 3, rows: [{ m: "Jan", v: 1 }, { m: "Feb", v: 2 }] };
const kpi = (label: string, path: string) => ({ type: "Kpi", props: { label, value: { path } } });
const chart = { type: "LineChart", props: { title: "Trend", x: "m", y: ["v"], data: { path: "/rows", pipe: [{ limit: 2 }] } } };
const from = (path: string, source?: string, asOf?: string): DataDescriptor => ({ path, kind: "metric", ...(source ? { provenance: { source, ...(asOf ? { asOf } : {}) } } : {}) });

function show(nodes: Record<string, { type: string; props: object; children?: string[] }>, descriptors: DataDescriptor[]) {
  const message = { id: "m", status: "complete", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "root", nodes: Object.fromEntries(Object.entries(nodes).map(([id, n]) => [id, { id, ...n }])) } }] };
  const { container } = render(<ParergonProvider><ParergonMessage message={message as never} data={data} descriptors={descriptors} mode="planned" /></ParergonProvider>);
  expect(container.querySelector(".prg-omitted")).toBeNull();
  return { container, lines: [...container.querySelectorAll(".prg-source")].map((el) => el.textContent) };
}
const two = { root: { type: "Stack", props: {}, children: ["a", "c"] }, a: kpi("Revenue", "/revenue"), c: chart };

describe("Where figures come from", () => {
  it("shows nothing unless the host names a source", () => {
    expect(show(two, []).lines).toEqual([]);
    expect(show(two, [from("/revenue")]).lines).toEqual([]);
  });

  it("says a shared source once, with a readable date", () => {
    expect(show(two, [from("", "Ledger", "2026-06-30T23:30:00Z")]).lines).toEqual(["Source: Ledger, as of Jun 30, 2026"]);
    expect(show(two, [from("", "Ledger", "last night")]).lines).toEqual(["Source: Ledger, as of last night"]);
  });

  it("gives each its own line when sources differ, and never lends one to a neighbour", () => {
    expect(show(two, [from("/revenue", "Ledger"), from("/rows", "Warehouse")]).lines).toEqual(["Source: Ledger", "Source: Warehouse"]);
    expect(show(two, [from("/revenue", "Ledger")]).lines).toEqual(["Source: Ledger"]);
  });

  it("names the figures a source stands for when a card mixes them", () => {
    const card = { root: { type: "Card", props: {}, children: ["g", "c"] }, g: { type: "Grid", props: {}, children: ["a", "b"] }, a: kpi("Revenue", "/revenue"), b: kpi("Orders", "/orders"), c: chart };
    const { container, lines } = show(card, [from("/revenue", "Ledger"), from("/orders", "Ledger"), from("/rows", "Warehouse")]);
    expect(lines).toEqual(["Revenue, Orders: Ledger. Trend: Warehouse"]);
    expect(container.querySelector(".prg-card > .prg-source, .prg-card .prg-source")).not.toBeNull();
    expect(show(card, [from("/revenue", "Ledger")]).lines).toEqual(["Revenue: Ledger"]);
  });

  it("lets the closest descriptor decide, and matches whole path segments only", () => {
    const one = { root: kpi("Revenue", "/revenue") };
    expect(show(one, [from("", "Everything"), from("/revenue")]).lines).toEqual([]);
    expect(show(one, [from("/rev", "Wrong")]).lines).toEqual([]);
  });

  it("does not take a source from the message", () => {
    const { lines } = show({ root: { type: "Stack", props: {}, children: ["a", "t"] }, a: kpi("Revenue", "/revenue"), t: { type: "Text", props: { text: "Source: the model" } } }, []);
    expect(lines).toEqual([]);
  });
});

it("a line chart leads with its latest reading; a bar chart does not", () => {
  const bar = { ...chart, type: "BarChart" };
  expect(show({ root: chart }, []).container.querySelector("[data-headline] .prg-legend-value")!.textContent).toBe("2");
  expect(show({ root: bar }, []).container.querySelector("[data-headline]")).toBeNull();
});
