/** The Angular renderer: the same surfaces, checked by the same definitions, drawn from the host's data. */
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { createEngineStore, type Diagnostic } from "@parergon/core";
import axe from "axe-core";
import { defaultCatalog, ParergonMessage, standardRegistry } from "../src/public-api";

type N = { id: string; component: string; props?: object; children?: string[] };
const surface = (root: string, components: N[]) => ({ id: "s1", revision: 0, rootId: root, nodes: Object.fromEntries(components.map((c) => [c.id, { id: c.id, type: c.component, props: c.props ?? {}, ...(c.children ? { children: c.children } : {}) }])) });
const answer = (components: N[], data?: unknown) => ({
  id: "m1",
  status: "complete",
  parts: [{ type: "text", id: "t1", text: "Revenue grew.\n\nNorth led." }, { type: "surface", id: "s1", surface: surface("root", components) }],
  ...(data === undefined ? {} : { data }),
});
const kpis = [
  { id: "root", component: "Grid", props: { columns: 2 }, children: ["rev", "churn"] },
  { id: "rev", component: "Kpi", props: { label: "Revenue", value: { path: "/revenue" }, unit: "USD", delta: { path: "/change" }, goodWhen: "up" } },
  { id: "churn", component: "Kpi", props: { label: "Churn", value: { path: "/churn" }, unit: "%" } },
];

async function show(inputs: Record<string, unknown>) {
  const fixture = TestBed.createComponent(ParergonMessage);
  for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
  await fixture.whenStable();
  return fixture;
}
const text = (el: Element, sel: string) => [...el.querySelectorAll(sel)].map((e) => e.textContent?.replace(/\s+/g, " ").trim());
const cells = (el: Element) => [...el.querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.textContent?.trim()).join(" "));

it("draws figures from the host's data, never from the model", async () => {
  const f = await show({ message: answer(kpis), data: { revenue: 412000, change: 12000, churn: 2.4 } });
  const el: HTMLElement = f.nativeElement;
  expect(text(el, ".prg-markdown p")).toEqual(["Revenue grew.", "North led."]);
  expect(text(el, ".prg-kpi-value")).toEqual(["$412,000", "2.4%"]);
  expect(el.querySelector(".prg-kpi-delta")!.getAttribute("data-tone")).toBe("good");
  expect(text(el, ".prg-kpi-change")[0]).toBe("$12,000 increase");
  expect(el.querySelector(".prg-grid")!.getAttribute("data-columns")).toBe("2");
  expect(el.classList.contains("prg-message")).toBe(true);
});

it("says why a figure is missing, and a literal figure from the model is refused", async () => {
  const diagnostics: Diagnostic[] = [];
  const f = TestBed.createComponent(ParergonMessage);
  f.componentInstance.diagnostic.subscribe((d) => diagnostics.push(d));
  f.componentRef.setInput("message", answer([{ id: "root", component: "Kpi", props: { label: "Revenue", value: { path: "/revenue" } } }]));
  f.componentRef.setInput("data", { revenue: null });
  await f.whenStable();
  expect(text(f.nativeElement, ".prg-value-state")).toEqual(["No value"]);

  f.componentRef.setInput("message", answer([{ id: "root", component: "Kpi", props: { label: "Revenue", value: 999 } }]));
  await f.whenStable();
  expect(f.nativeElement.querySelector(".prg-kpi")).toBeNull();
  expect(text(f.nativeElement, ".prg-omitted")).toEqual(["Part of this answer could not be shown."]);
  expect(diagnostics.length).toBeGreaterThan(0);
});

it("draws a table with row headers and the same number words as React", async () => {
  const f = await show({
    message: answer([{ id: "root", component: "Table", props: { caption: "Stores", rows: { path: "/rows" }, rowKey: "store", columns: [{ key: "store", label: "Store" }, { key: "revenue", label: "Revenue", unit: "USD" }, { key: "year", label: "Year" }] } }]),
    data: { rows: [{ store: "North", revenue: 1200.5, year: 2026 }, { store: "South", revenue: -80, year: 2025 }] },
  });
  const el: HTMLElement = f.nativeElement;
  expect(cells(el)).toEqual(["North $1,200.50 2026", "South −$80.00 2025"]);
  expect(el.querySelector("tbody th")!.getAttribute("scope")).toBe("row");
  expect(el.querySelectorAll("td")[0]!.getAttribute("data-align")).toBe("end");
  const result = await axe.run(el, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
  expect(result.violations).toEqual([]);
});

it("draws a heading and a callout, and its registry knows every type React's catalog has", async () => {
  const f = await show({ message: answer([{ id: "root", component: "Stack", children: ["h", "x"] }, { id: "h", component: "Heading", props: { text: "Summary", level: 2 } }, { id: "x", component: "Callout", props: { title: "Note", text: "Figures are provisional.", tone: "warning" } }]) });
  const el: HTMLElement = f.nativeElement;
  expect(el.querySelector("h2.prg-heading")!.textContent).toBe("Summary");
  expect(el.querySelector(".prg-callout")!.getAttribute("role")).toBe("note");
  expect(standardRegistry.has("LineChart")).toBe(true);
  expect(standardRegistry.has("Image")).toBe(true);
  expect(Object.keys(defaultCatalog)).toHaveLength(39);
});

it("plain text is shown as it is", async () => {
  const f = await show({ message: "Just words." });
  expect(text(f.nativeElement, ".prg-markdown p")).toEqual(["Just words."]);
});

it("follows a stream from a store", async () => {
  const store = createEngineStore({ registry: standardRegistry });
  @Component({ imports: [ParergonMessage], template: `<parergon-message [store]="store" messageId="m1" />` })
  class Host {
    store = store;
    shown = signal(0);
  }
  const f = TestBed.createComponent(Host);
  await f.whenStable();
  const ev = (seq: number, type: string, rest: object = {}) => ({ v: 1, messageId: "m1", streamId: "s", seq, type, ...rest });
  store.dispatch(ev(0, "message.start"));
  store.dispatch(ev(1, "text.delta", { partId: "t1", delta: "Count" }));
  await f.whenStable();
  expect(f.nativeElement.querySelector(".prg-message").getAttribute("data-status")).toBe("streaming");
  expect(text(f.nativeElement, ".prg-markdown p")).toEqual(["Count"]);
  store.dispatch(ev(2, "text.delta", { partId: "t1", delta: "ing done." }));
  store.dispatch(ev(3, "message.end"));
  await f.whenStable();
  expect(text(f.nativeElement, ".prg-markdown p")).toEqual(["Counting done."]);
  expect(f.nativeElement.querySelector(".prg-message").getAttribute("data-status")).toBe("complete");
});
