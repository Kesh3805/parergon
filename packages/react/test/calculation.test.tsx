/**
 * Linked calculations and a shared selection: a figure worked out from the reader's controls, in the
 * open, and one row chosen in a table that every table, chart and figure reading the same key follows.
 */
import axe from "axe-core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ParergonMessage, ParergonProvider } from "../src/index.js";

afterEach(cleanup);

type Nodes = Record<string, { type: string; props: object; children?: string[] }>;
function show(nodes: Nodes, data: object = {}) {
  const ids = Object.keys(nodes);
  const all = { root: { type: "Stack", props: {}, children: ids }, ...nodes };
  const message = { id: "m", status: "complete", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "root", nodes: Object.fromEntries(Object.entries(all).map(([id, n]) => [id, { id, ...n }])) } }] };
  return render(
    <ParergonProvider motion="none">
      <ParergonMessage message={message as never} data={data as never} mode="planned" />
    </ParergonProvider>,
  ).container;
}
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);
/** What is seen: the words said only to a screen reader left out. */
function text(el: Element | null | undefined) {
  const seen = el?.cloneNode(true) as Element | undefined;
  seen?.querySelectorAll(".prg-sr").forEach((n) => n.remove());
  // The working's pieces are spaced by the line's gap, not by text.
  const parts = seen?.classList.contains("prg-calculation-from") ? [...seen.children].map((n) => n.textContent) : [seen?.textContent];
  return parts.join(" ").replace(/\s+/g, " ").replace(/ ,/g, ",").trim();
}

const days = { type: "Slider", props: { label: "Days", stateKey: "days", min: 1, max: 30, defaultValue: 9 } };
const budget = { type: "Calculation", props: { label: "Trip budget", stateKey: "total", how: "multiply", unit: "JPY", note: "Flights are not included.", terms: [{ label: "Days", value: { state: "days" } }, { label: "Daily budget", value: { path: "/daily" }, unit: "JPY" }] } };

describe("Calculation", () => {
  it("shows the result large, with its working written out, and passes axe", async () => {
    const c = show({ days, budget }, { daily: 15000 });
    const card = await screen.findByRole("region", { name: "Trip budget" });
    expect(text(card.querySelector(".prg-calculation-said"))).toBe("¥135,000");
    const working = text(card.querySelector(".prg-calculation-from"))!;
    expect(working).toBe("Days 9 × Daily budget ¥15,000 = ¥135,000");
    expect(text(card.querySelector(".prg-x-note"))).toBe("Flights are not included.");
    expect(within(card).getByRole("status").textContent).toBe("Trip budget: ¥135,000. Rests on suggested values: Days");
    expect(c.textContent).not.toMatch(/NaN|undefined/);
    await clean();
  });

  it("works itself out again when a slider moves", async () => {
    show({ days, budget }, { daily: 15000 });
    const card = await screen.findByRole("region", { name: "Trip budget" });
    fireEvent.change(screen.getByLabelText("Days"), { target: { value: "10" } });
    expect(text(card.querySelector(".prg-calculation-said"))).toBe("¥150,000");
    expect(within(card).getByRole("status").textContent).toBe("Trip budget: ¥150,000");
  });

  it("chains: a second calculation reads the first, and follows it", async () => {
    const people = { type: "Calculation", props: { label: "Each of us", stateKey: "each", how: "divide", unit: "JPY", terms: [{ label: "Trip budget", value: { state: "total" }, unit: "JPY" }, { label: "People", value: { path: "/people" } }] } };
    show({ days, budget, people }, { daily: 15000, people: 3 });
    const each = await screen.findByRole("region", { name: "Each of us" });
    expect(text(each.querySelector(".prg-calculation-said"))).toBe("¥45,000");
    fireEvent.change(screen.getByLabelText("Days"), { target: { value: "12" } });
    expect(text(each.querySelector(".prg-calculation-said"))).toBe("¥60,000");
  });

  it("says which term stops it, and why, and never shows NaN", async () => {
    const nights = { type: "Calculation", props: { label: "Per night", stateKey: "pn", how: "divide", unit: "USD", terms: [{ label: "Cost", value: { path: "/cost" }, unit: "USD" }, { label: "Nights", value: { path: "/nights" } }] } };
    const missing = { type: "Calculation", props: { label: "Total", stateKey: "t", how: "add", terms: [{ label: "Base", value: { path: "/cost" } }, { label: "Daily budget", value: { path: "/nope" } }] } };
    const c = show({ nights, missing }, { cost: 900, nights: 0 });
    const card = await screen.findByRole("region", { name: "Per night" });
    expect(text(card.querySelector(".prg-value-state"))).toBe("Nights is zero, so this cannot be divided");
    expect(card.querySelector(".prg-calculation-said")).toBeNull();
    expect(within(card).getByRole("status").textContent).toBe("Nights is zero, so this cannot be divided");
    expect(text(screen.getByRole("region", { name: "Total" }).querySelector(".prg-value-state"))).toBe("Daily budget: not available");
    expect(c.textContent).not.toMatch(/NaN|Infinity/);
  });

  it("names the least and the most in words", async () => {
    const least = { type: "Calculation", props: { label: "Cheapest", stateKey: "c", how: "min", terms: [{ label: "Rail", value: { path: "/a" } }, { label: "Bus", value: { path: "/b" } }] } };
    show({ least }, { a: 40, b: 25 });
    const card = await screen.findByRole("region", { name: "Cheapest" });
    expect(text(card.querySelector(".prg-calculation-from"))).toBe("The least of Rail 40, Bus 25 = 25");
  });
});

describe("Shared selection", () => {
  const rows = [
    { id: "north", name: "North", v: 120 },
    { id: "south", name: "South", v: 80 },
  ];
  const table = (caption: string, extra: object = {}) => ({ type: "Table", props: { caption, rows: { path: "/rows" }, rowKey: "id", selectKey: "store", columns: [{ key: "id", label: "Store" }, { key: "v", label: "Sales" }], ...extra } });
  const bars = { type: "BarChart", props: { title: "Sales", data: { path: "/rows" }, x: "id", y: ["v"], selectKey: "store" } };
  const picked = (c: Element) => [...c.querySelectorAll("tr[data-picked]")].map((tr) => tr.querySelector("th")!.textContent);

  it("a row chosen in one table is marked in another and in a chart; choosing it again clears it", () => {
    const c = show({ a: table("First"), b: table("Second"), bars }, { rows });
    const [first, second] = [screen.getByRole("table", { name: "First" }), screen.getByRole("table", { name: "Second" })];
    expect(c.querySelector(".prg-chart[data-picking]")).toBeNull();
    const button = within(first).getByRole("button", { name: "south" });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(button);
    expect(picked(c)).toEqual(["south", "south"]);
    expect(within(second).getByRole("button", { name: "south" }).getAttribute("aria-pressed")).toBe("true");
    const chart = c.querySelector(".prg-chart[data-picking]")!;
    expect(chart).not.toBeNull();
    expect([...chart.querySelectorAll(".prg-bar")].map((b) => b.hasAttribute("data-picked"))).toEqual([false, true]);
    fireEvent.click(within(second).getByRole("button", { name: "south" }));
    expect(picked(c)).toEqual([]);
    expect(c.querySelector("[data-picking], [data-picked]")).toBeNull();
  });

  it("starts with defaultSelected chosen, in lines, slices and rankings too", async () => {
    const line = { type: "LineChart", props: { title: "Trend", data: { path: "/months" }, x: "m", y: ["north", "south"], selectKey: "store" } };
    const donut = { type: "DonutChart", props: { title: "Mix", data: { path: "/rows" }, label: "id", value: "v", selectKey: "store" } };
    const ranking = { type: "Ranking", props: { title: "Ranked", data: { path: "/rows" }, label: "id", value: "v", selectKey: "store" } };
    const months = [{ m: "2026-01", north: 1, south: 2 }, { m: "2026-02", north: 3, south: 4 }];
    const c = show({ a: table("First", { defaultSelected: "north" }), line, donut, ranking }, { rows, months });
    expect(picked(c)).toEqual(["north"]);
    expect([...c.querySelectorAll(".prg-line")].map((g) => g.hasAttribute("data-picked"))).toEqual([true, false]);
    expect([...c.querySelectorAll(".prg-slice")].map((g) => g.hasAttribute("data-picked"))).toEqual([true, false]);
    expect(c.querySelectorAll(".prg-parts li[data-picked]")).toHaveLength(1);
    const ranked = c.querySelector<HTMLElement>(".prg-ranking")!;
    expect(ranked.hasAttribute("data-picking")).toBe(true);
    fireEvent.click(within(ranked).getByRole("button", { name: "south" }));
    expect(picked(c)).toEqual(["south"]);
    expect([...c.querySelectorAll(".prg-line")].map((g) => g.hasAttribute("data-picked"))).toEqual([false, true]);
    await clean();
  });

  it("a figure filtered on the selection changes with the pick", () => {
    const kpi = { type: "Kpi", props: { label: "Chosen store", value: { path: "/rows", pipe: [{ filter: { field: "id", eq: { state: "store" } } }, { sum: "v" }] } } };
    const c = show({ a: table("Stores", { defaultSelected: "north" }), kpi }, { rows });
    const figure = () => text(c.querySelector(".prg-kpi-value"));
    expect(figure()).toBe("120");
    fireEvent.click(screen.getByRole("button", { name: "south" }));
    expect(figure()).toBe("80");
  });
});
