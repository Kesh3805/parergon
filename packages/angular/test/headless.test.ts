/** Answers drawn by an app's own components: everything but the looks is the engine's. */
import { Component, input } from "@angular/core";
import { describeData } from "../describe/index";
import { formatCell, ownCatalog, stateOf, type StandardProps } from "../headless/index";
import { defaultCatalog, defineComponent, PrgChildren, replaceComponents, s, type PrgPart } from "../src/public-api";
import { read, reads, show } from "./helpers";

@Component({ selector: "x-table", template: `<table><caption>{{ part().props.caption }}</caption>@for (row of $any(part().props.rows ?? []); track $index) {<tr>@for (c of part().props.columns; track c.key) {<td>{{ cell(row[c.key], c.unit) }}</td>}</tr>}</table>` })
class Table {
  readonly part = input.required<PrgPart<StandardProps<"Table">>>();
  protected readonly cell = formatCell;
}
@Component({ selector: "x-kpi", template: `<output [attr.data-state]="state(part().node, '/value')">{{ part().props.label }}: {{ cell(part().props.value, part().props.unit) }}</output>` })
class Kpi {
  readonly part = input.required<PrgPart<StandardProps<"Kpi">>>();
  protected readonly cell = formatCell;
  protected readonly state = stateOf;
}
@Component({ selector: "x-bars", template: `<b>{{ part().props.title }}</b>` })
class Bars {
  readonly part = input.required<PrgPart<StandardProps<"BarChart">>>();
}
@Component({ selector: "x-box", imports: [PrgChildren], template: `<section><prg-children [part]="part()" /></section>` })
class Box {
  readonly part = input.required<PrgPart<StandardProps<"Stack">>>();
}
@Component({ selector: "x-save", template: `<button (click)="part().action('onPress').run()">{{ part().props.label }} {{ part().action("onPress").state().status }}</button>` })
class Save {
  readonly part = input.required<PrgPart<StandardProps<"Button">>>();
}
afterEach(() => document.body.replaceChildren());
const only = ownCatalog({ components: { Table } });
const surface = (nodes: object) => ({ id: "m", status: "complete", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "a", nodes } }] });

const cases: Record<string, object> = {
  line: { total: 1234, months: [{ month: "2026-01", revenue: 400 }, { month: "2026-02", revenue: 500 }, { month: "2026-03", revenue: 334 }] },
  "bars and facts": { byTeam: [{ team: "A", won: 3, lost: 9 }, { team: "B", won: 5, lost: 7 }], owner: { name: "Ada", seats: 42 } },
  share: { spendByCategory: [{ category: "Rent", amount: 700 }, { category: "Food", amount: 312 }] },
  checklist: { tasks: [{ task: "Book", done: true }, { task: "Pack", done: false }] },
  timeline: { events: [{ event: "Kickoff", date: "2026-02-03" }, { event: "Launch", date: "2026-05-09" }] },
};
it.each(Object.entries(cases))("says everything as a table when only a table is connected: %s", async (_, data) => {
  const { el } = await show({ data, descriptors: describeData(data as never), message: "", catalog: only });
  const figures: number[] = [];
  JSON.stringify(data, (_key, v) => (typeof v === "number" && figures.push(v), v));
  for (const n of figures) expect([formatCell(n), String(n)].some((said) => el.textContent!.includes(said)), String(n)).toBe(true);
  expect(el.querySelectorAll("table").length).toBeGreaterThan(0);
  expect(el.textContent).not.toMatch(/undefined|NaN|\[object/);
  // None of our own drawings.
  expect(el.querySelector(".prg-kpi, .prg-stack, .prg-grid, .prg-table, .prg-chart, .prg-section")).toBeNull();
});

it("says rows once when both a chart and its table would be tables, and twice when the chart is connected", async () => {
  const data = { invoices: [{ customer: "Harbor", due_date: "2026-07-04", amount_usd: 18400 }, { customer: "Lind", due_date: "2026-07-11", amount_usd: 9250 }] };
  const one = await show({ data, descriptors: describeData(data), message: "", catalog: only });
  expect(reads(one.el, "caption")).toEqual(["Invoices"]);
  expect(one.el.textContent).toContain("Jul 4, 2026");
  const both = await show({ data, descriptors: describeData(data), message: "", catalog: ownCatalog({ components: { Table, BarChart: Bars } }) });
  expect(reads(both.el, "b")).toEqual(["Invoices"]);
  expect(reads(both.el, "caption")).toEqual(["Every customer"]);
});

it("keeps every rule: a typed figure and a type that is not connected are refused", async () => {
  const typed = await show({ message: surface({ a: { id: "a", type: "Kpi", props: { label: "Revenue", value: 9_000_000 } } }), catalog: ownCatalog({ components: { Table, Kpi } }) });
  expect(read(typed.el)).toBe("Part of this answer could not be shown.");
  expect(typed.codes().length).toBeGreaterThan(0);
  const button = await show({ message: surface({ a: { id: "a", type: "Button", props: { label: "Pay", onPress: { action: "pay" } } } }), actions: { pay: { handler: () => 1 } }, catalog: only });
  expect(button.el.textContent).not.toContain("Pay");
});

it("runs your actions, draws children, and follows new data", async () => {
  const save = vi.fn();
  const message = surface({ a: { id: "a", type: "Stack", props: {}, children: ["k", "b"] }, k: { id: "k", type: "Kpi", props: { label: "Seats", value: { path: "/n" } } }, b: { id: "b", type: "Button", props: { label: "Save", onPress: { action: "save" } } } });
  const { el, f, settle } = await show({ message, data: { n: 4 }, actions: { save: { handler: save } }, catalog: ownCatalog({ components: { Table, Kpi, Stack: Box, Button: Save } }) });
  expect(reads(el, "section output")).toEqual(["Seats: 4"]);
  el.querySelector("button")!.click();
  await settle();
  expect(save).toHaveBeenCalledOnce();
  expect(reads(el, "button")).toEqual(["Save success"]);
  f.componentRef.setInput("data", { n: 5 });
  await settle();
  expect(reads(el, "output")).toEqual(["Seats: 5"]);
});

it("takes types of your own, and swaps one type of the built-in catalog", async () => {
  @Component({ selector: "x-seats", template: `<i>{{ part().props.taken }} taken</i>` })
  class Seats {
    readonly part = input.required<PrgPart<{ taken: number }>>();
  }
  const entry = defineComponent<{ taken: number }>({ definition: { type: "Seats", props: s.object({ taken: s.number() }), bindable: ["taken"], requiresBinding: ["taken"] }, component: Seats });
  const seats = await show({ message: surface({ a: { id: "a", type: "Seats", props: { taken: { path: "/n" } } } }), data: { n: 21 }, catalog: ownCatalog({ components: { Table }, catalog: { Seats: entry } }) });
  expect(read(seats.el)).toBe("21 taken");
  const swapped = replaceComponents(defaultCatalog, { Kpi });
  expect(swapped["Kpi"]!.definition).toBe(defaultCatalog["Kpi"]!.definition);
  const kpi = await show({ data: { total: 5 }, descriptors: [{ path: "/total", kind: "metric", label: "Total" }], message: "", catalog: swapped });
  expect(reads(kpi.el, "output")).toEqual(["Total: 5"]);
  expect(() => replaceComponents({}, { Kpi })).toThrow(/no "Kpi"/);
});
