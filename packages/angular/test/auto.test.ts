/** Automatic mode: the app's data laid out with no model writing any layout, drawn as React draws it. */
import { createEngineStore } from "@parergon/core";
import { describeData, tidy, toolDescriptors } from "../describe/index";
import { standardRegistry } from "../src/public-api";
import { message, outline, reads, show, violations } from "./helpers";
import { drawnByReact } from "./react.mjs";

afterEach(() => document.body.replaceChildren());

const rows = (n: number, of: (i: number) => object) => Array.from({ length: n }, (_, i) => of(i));
const results: Record<string, unknown> = {
  "one figure": { revenue_usd: 1200 },
  "several figures": { revenue: 1200, orders: 31, churn_rate: 2.4 },
  "a series": { months: rows(6, (i) => ({ month: `2026-0${i + 1}`, revenue: 100 + i * 9 })) },
  "a series, newest first": { months: rows(6, (i) => ({ month: `2026-0${6 - i}`, revenue: 100 + i * 9 })) },
  "a table to compare": { stores: [{ store: "North", revenue: 12 }, { store: "South", revenue: 9 }, { store: "East", revenue: 4 }] },
  "a long table": { orders: rows(20, (i) => ({ id: `o${i}`, customer: `C${i}`, total: i * 3, currency: "EUR", paid: i % 2 === 0 })) },
  "a record": { customer: { name: "Ada", plan: "Team", seats: 12, since: "2024-02-01" } },
  "a checklist": { tasks: [{ title: "Book", done: true }, { title: "Pay", done: false }] },
  "a timeline": { events: [{ title: "Kick-off", date: "2026-10-12" }, { title: "Review", date: "2026-11-02" }] },
  "rows under a day they share, with sentences in them": { plan: rows(6, (i) => ({ day: `Day ${1 + Math.floor(i / 3)}`, time: `1${i}:00`, what: "Walk along the river to the old bridge, then on to the market" })) },
  "facts beside a trend": { city: "Lisbon", country: "Portugal", days: rows(5, (i) => ({ date: `2026-05-0${i + 1}`, high: 20 + i })) },
  "a budget with its total": { budget: [{ item: "Rent", cost: 900 }, { item: "Food", cost: 300 }, { item: "Travel", cost: 100 }, { item: "Total", cost: 1300 }] },
  "nothing to show": {},
  "an empty list": { orders: [] },
  "several things": { total: 40, months: rows(4, (i) => ({ month: `2026-0${i + 1}`, a: i, b: 9 - i })), tasks: [{ title: "Book", done: true }] },
};

async function both(props: Record<string, unknown>) {
  const want = await drawnByReact(props);
  const got = await show({ ...props, motion: "none" });
  for (const el of [want.host, got.el]) await vi.waitFor(() => expect(el.querySelector(".prg-plain")).toBeNull(), { timeout: 10_000 });
  await vi.waitFor(() => expect(want.host.querySelector("[data-prg-shape]")).toBeNull(), { timeout: 10_000 });
  const compare = () => expect(outline(got.el, true)).toEqual(outline(want.host.firstElementChild!, true));
  return { ...got, want, compare };
}

it.each(Object.entries(results))("lays out %s as React does, with nothing said against it", async (_, data) => {
  const { el, compare, codes, want } = await both({ message: "Here it is.", data, descriptors: describeData(data) });
  compare();
  expect(codes()).toEqual([]);
  expect(await violations(el)).toEqual([]);
  want.unmount();
});

it("a nested result is opened and a wrong guess corrected, as in React", async () => {
  const raw = { readings: rows(6, (i) => ({ time: `2026-06-0${i + 1}`, data: { details: { temp: 12 + i, wind: 3 + i } } })) };
  const { data } = tidy(raw);
  const refused: unknown[] = [];
  const descriptors = describeData(data, { "/readings/*/data.details.temp": { label: "Air temperature" }, "/nope": { label: "Nothing" } }, (p) => refused.push(p));
  expect(refused).toHaveLength(1);
  const { el, compare, codes, want } = await both({ message: "Here it is.", data, descriptors });
  compare();
  expect(el.querySelectorAll("figure").length).toBeGreaterThan(0);
  expect(el.textContent).toContain("Air temperature");
  expect(codes()).toEqual([]);
  want.unmount();
});

it("the sentence leads, figures follow it, and evidence follows all the words; a gap keeps its place", async () => {
  const data = { total: 5, log: [{ at: "a", n: 1 }] };
  const lead = await both({ message: "Words.\n\nMore of them.", data, descriptors: [{ path: "/total", kind: "metric", label: "Total" }] });
  lead.compare();
  expect([...lead.el.children].findIndex((c) => c.className === "prg-surface")).toBe(1);
  expect(lead.el.children).toHaveLength(3);
  const after = await both({ message: "Words.", data, descriptors: [{ path: "/log", kind: "table", label: "Log", role: "evidence" }] });
  after.compare();
  expect(after.el.lastElementChild!.className).toBe("prg-surface");
  // The model's own surface was refused: what the app describes takes its place, and the gap is still said.
  const refused = message({ k: { type: "Kpi", props: { label: "Total", value: 999 } } });
  const gap = await both({ message: refused, data, descriptors: [{ path: "/total", kind: "metric", label: "Total" }] });
  gap.compare();
  expect(gap.el.querySelector(".prg-omitted")).not.toBeNull();
  expect(gap.codes()).toContain("binding.required");
});

it.each(["markdown", "auto", "planned"])("mode %s shows what React shows", async (mode) => {
  const planned = { ...message({ k: { type: "Kpi", props: { label: "Total", value: { path: "/total" } } } }) };
  const args = { data: { total: 5 }, descriptors: [{ path: "/total", kind: "metric", label: "Laid out" }], mode };
  for (const m of ["Words.", planned]) {
    const { compare, want } = await both({ message: m, ...args });
    compare();
    want.unmount();
  }
});

it("says what a descriptor got wrong, once, and draws the rest", async () => {
  const { el, codes, f, settle } = await show({ message: "Hi", data: { a: 1 }, descriptors: [{ path: "/a", kind: "metric" }, { path: "/nope", kind: "metric" }] });
  const first = codes().length;
  expect(first).toBeGreaterThan(0);
  expect(reads(el, ".prg-kpi-value")).toEqual(["1"]);
  f.componentRef.setInput("message", "Hi again");
  await settle();
  expect(codes()).toHaveLength(first);
});

it("a tool result in a stream is laid out by the tool's name, and text that streams lays nothing out again", async () => {
  const store = createEngineStore({ registry: standardRegistry });
  const { el, f, settle } = await show({ store, messageId: "m" });
  // Nothing yet is an answer on its way, as in React.
  expect(el.getAttribute("aria-busy")).toBe("true");
  const tool = { type: "tool", id: "t", toolCallId: "c1", toolName: "sales", state: "complete", dataPath: "/tools/c1" };
  const say = async (...parts: object[]) => {
    store.setMessage({ id: "m", status: "streaming", parts: [tool, ...parts], data } as never);
    await settle();
  };
  const data = { tools: { c1: { stores: [{ store: "N", revenue: 3 }, { store: "S", revenue: 2 }] } } };
  await say();
  f.componentRef.setInput("descriptors", toolDescriptors(store.getMessage("m") as never, { sales: "auto" }));
  await settle();
  const bar = el.querySelector(".prg-bar");
  expect(bar).not.toBeNull();
  const laidOut = () => (f.componentInstance as unknown as { composed(): unknown }).composed();
  await say({ type: "text", id: "w", text: "North" });
  const once = laidOut();
  await say({ type: "text", id: "w", text: "North leads by far" });
  expect(laidOut()).toBe(once);
  expect(el.querySelector(".prg-bar")).toBe(bar);
});
