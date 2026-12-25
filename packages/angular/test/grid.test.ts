/** The grid, held to React's step by step, and the rest of what its reader can do. */
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ParergonGrid, type AskContext, type FieldSpec } from "@parergon/angular/grid";
import { provideParergon } from "../src/public-api";
import { inStep, violations, type Step } from "./helpers";
import { partByReact } from "./react.mjs";

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const fields: FieldSpec[] = [
  { key: "store", label: "Store", semantic: "category" },
  { key: "revenue", label: "Revenue", semantic: "money", unit: "USD" },
  { key: "margin", label: "Margin", semantic: "percent" },
  { key: "opened", label: "Opened", semantic: "time" },
];
const rows = [
  { store: "North 1", revenue: 120, margin: 4, opened: "2026-01-01" },
  { store: "South 2", revenue: 80, margin: 9.5, opened: "2026-02-01" },
  { store: "North 3", revenue: null, margin: 1, opened: "2026-03-01" },
  { store: null, revenue: 80, margin: 2, opened: "2026-02-01" },
];
const many = (n: number) => Array.from({ length: n }, (_, i) => ({ store: `Store ${i + 1}`, revenue: (i * 37) % 9000, margin: (i % 40) + 0.5, opened: "2026-01-01" }));

async function grid(inputs: object) {
  const f = TestBed.createComponent(ParergonGrid);
  document.body.append(f.nativeElement);
  for (const [k, v] of Object.entries({ id: "s", title: "Stores", fields, data: rows, ...inputs })) f.componentRef.setInput(k, v);
  await f.whenStable();
  return { f, el: f.nativeElement as HTMLElement, settle: () => f.whenStable() };
}
async function both(inputs: object, steps: readonly Step[]) {
  const want = await partByReact("grid/index.js", "ParergonGrid", { id: "s", title: "Stores", fields, data: rows, ...inputs });
  TestBed.configureTestingModule({ providers: [provideParergon({ motion: "none" })] });
  const { el, settle } = await grid(inputs);
  await inStep(want.host.firstElementChild!, el, settle, steps);
  want.unmount();
  want.host.remove();
  expect(await violations(el)).toEqual([]);
}
const head = (nth: number, init: object = {}): Step => ["click", "[role=columnheader] button", { nth, ...init }];
const tool = (nth: number): Step => ["click", ".prg-dgrid-tool", { nth }];

it("sorts from the headers as React's does", () => both({}, [head(1), head(1), head(1), head(0), head(1, { shiftKey: true }), head(3, { ctrlKey: true }), head(0, { metaKey: true }), head(0, { shiftKey: true })]));

it("sorts from the Sort button as React's does", () =>
  both({}, [tool(0), ["change", "select", { value: "store" }], ["change", "select", { value: "revenue" }], ["click", ".prg-dgrid-way", { nth: 0 }], ["click", ".prg-dgrid-drop", { nth: 0 }], ["click", ".prg-dgrid-drop", { nth: 0 }], tool(0)]));

it("filters as React's does, down to nothing and back", () =>
  both({}, [tool(1), ["input", "input[type=search]", { value: "north" }], ["input", ".prg-dgrid-range input", { value: "$100" }], ["input", ".prg-dgrid-range input", { value: "lots" }], ["input", ".prg-dgrid-range input", { value: "5000" }], tool(0), tool(1)]));

it("moves, selects and totals as React's does", () => {
  const cell = "[role=gridcell]";
  const key = (key: string, init: object = {}): Step => ["keydown", cell, { key, ...init }];
  return both({ onAsk: () => {} }, [["click", cell, { nth: 5 }], key("ArrowRight"), key("ArrowDown", { shiftKey: true }), key("ArrowUp", { shiftKey: true }), key("Home"), key("End"), key("End", { ctrlKey: true }), key("PageUp"), key("Escape"), key("a", { ctrlKey: true }), ["click", cell, { nth: 9, shiftKey: true }], head(2)]);
});

it("widens a column as React's does", () => {
  const edge = "[role=separator]";
  // jsdom knows no pointer that a drag could be captured with.
  vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => {});
  const key = (key: string, init: object = {}): Step => ["keydown", edge, { key, ...init }];
  return both({}, [key("End"), key("ArrowRight"), key("ArrowLeft", { shiftKey: true }), key("Home"), key("Enter"), ["pointerdown", edge, { button: 0, clientX: 100 }], ["pointermove", edge, { clientX: 300 }], ["pointerup", edge], ["pointermove", edge, { clientX: 400 }], ["dblclick", edge]]);
});

it("refuses, and shows an empty table, as React's does", async () => {
  await both({ data: [{ store: "A", revenue: "12,000", margin: 1 }] }, []);
  TestBed.resetTestingModule();
  await both({ data: [] }, []);
});

it("puts only a window of fifty thousand rows in the page, and follows the scroll", async () => {
  const { el, settle } = await grid({ data: many(50_000) });
  expect(el.querySelector("[role=grid]")!.getAttribute("aria-rowcount")).toBe("50001");
  expect(el.querySelectorAll("[role=row]").length).toBeLessThan(30);
  const body = el.querySelector(".prg-dgrid-body")!;
  body.scrollTop = 40_000;
  body.dispatchEvent(new Event("scroll"));
  await settle();
  expect(el.querySelector('[data-cell="1000:0"]')!.textContent).toBe("Store 1001");
  expect(el.querySelectorAll("[role=row]").length).toBeLessThan(30);
});

it("a filter over a big table waits for a pause in the typing", async () => {
  const { el, settle } = await grid({ data: many(6_000) });
  el.querySelectorAll<HTMLElement>(".prg-dgrid-tool")[1]!.click();
  await settle();
  const field = el.querySelector<HTMLInputElement>("input[type=search]")!;
  field.value = "Store 599";
  field.dispatchEvent(new Event("input"));
  await settle();
  const count = () => el.querySelector(".prg-dgrid-count")!.textContent;
  expect(count()).toBe("6,000 rows");
  await vi.waitFor(() => expect(count()).toBe("11 of 6,000 rows"));
});

it("focus goes with the cell, and to the next button when a sort key is dropped", async () => {
  const { el, settle } = await grid({});
  const cells = () => el.querySelectorAll<HTMLElement>("[role=gridcell]");
  cells()[0]!.click();
  await settle();
  cells()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  await settle();
  expect(document.activeElement!.getAttribute("data-cell")).toBe("1:0");
  const headers = el.querySelectorAll<HTMLElement>("[role=columnheader] button");
  headers[0]!.click();
  headers[1]!.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true }));
  el.querySelector<HTMLElement>(".prg-dgrid-tool")!.click();
  await settle();
  for (const next of ["Stop sorting by Revenue", "Sort by"]) {
    el.querySelector<HTMLElement>(".prg-dgrid-drop")!.click();
    await settle();
    expect(document.activeElement!.getAttribute("aria-label")).toBe(next);
  }
});

it("asks about the rows, with the filters, and with figures only when told to", async () => {
  const onAsk = vi.fn<(a: AskContext) => void>();
  const { f, el, settle } = await grid({ onAsk });
  el.querySelectorAll<HTMLElement>(".prg-dgrid-tool")[1]!.click();
  await settle();
  const field = el.querySelector<HTMLInputElement>("input[type=search]")!;
  field.value = "north";
  field.dispatchEvent(new Event("input"));
  await settle();
  const cells = el.querySelectorAll<HTMLElement>("[role=gridcell]");
  cells[0]!.click();
  cells[4]!.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true }));
  await settle();
  el.querySelector<HTMLElement>(".prg-dgrid-ask")!.click();
  expect(onAsk.mock.calls[0]![0].draft).toBe("What explains Revenue and Margin over 2 rows, from North 1 to North 3?");
  expect(onAsk.mock.calls[0]![0].context).toContain('Only rows where Store contains "north" were shown');
  expect(onAsk.mock.calls[0]![0].context).not.toContain("$120");
  f.componentRef.setInput("includeFigures", true);
  await settle();
  el.querySelector<HTMLElement>(".prg-dgrid-ask")!.click();
  expect(onAsk.mock.calls[1]![0].context).toContain("Revenue: Revenue, total $120");
});

it("takes a column table, such as an Arrow table, as it is", async () => {
  const cols: Record<string, unknown[]> = { store: ["A", "B"], revenue: [10n, 20n], margin: [1, 2], opened: ["2026-01-01", "2026-01-02"] };
  const { el } = await grid({ data: { numRows: 2, getChild: (k: string) => ({ get: (i: number) => cols[k]![i] }) } });
  expect(el.querySelector('[data-cell="1:1"]')!.textContent).toBe("$20");
});

it("selects by box, finds in any column and says missing words, as React's does", () =>
  both({ rowId: "store", checkboxes: true, search: true, words: { null: "Not reported" } }, [["click", ".prg-dgrid-box", { nth: 1 }], head(1), ["input", ".prg-dgrid-find input", { value: "south" }], ["input", ".prg-dgrid-find input", { value: "" }]]));

it("keeps the selection, the open row and focus with their records when the data is replaced", async () => {
  @Component({
    imports: [ParergonGrid],
    template: `
      <ng-template #more let-row>Details of {{ data()[row]!.store }}</ng-template>
      <ng-template #above let-view>{{ view.rows.length }} shown, {{ view.selected.length }} chosen</ng-template>
      <parergon-grid id="s" title="Stores" [fields]="fields" [data]="data()" rowId="store" [checkboxes]="true" [details]="more" [summary]="above" />
    `,
  })
  class Host {
    readonly fields = fields;
    readonly data = signal(rows.slice(0, 3));
  }
  const f = TestBed.createComponent(Host);
  document.body.append(f.nativeElement);
  await f.whenStable();
  const el = f.nativeElement as HTMLElement;
  const box = (name: string) => el.querySelector<HTMLInputElement>(`[aria-label="Select ${name}"]`)!;
  box("South 2").click();
  el.querySelector<HTMLElement>('[aria-label="Details for North 3"]')!.click();
  box("South 2").focus();
  await f.whenStable();
  expect(el.textContent).toContain("3 shown, 1 chosen");
  f.componentInstance.data.set([rows[2]!, rows[1]!, { ...rows[0]!, store: "East 9" }]);
  await f.whenStable();
  expect(box("South 2").checked).toBe(true);
  expect(document.activeElement).toBe(box("South 2"));
  expect(el.textContent).toContain("Details of North 3");
  f.componentInstance.data.set([rows[2]!]);
  await f.whenStable();
  expect(el.textContent).toContain("1 shown, 0 chosen");
  expect(await violations(el)).toEqual([]);
});
