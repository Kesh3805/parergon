/** A grid whose data changes while a reader uses it: what they did stays with the record they did it to. */
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, expect, it } from "vitest";
import { ParergonGrid, workOut, type GridField, type ParergonGridProps } from "../src/grid/index.js";

afterEach(cleanup);
type Load = { id: string; carrier: string; cost: number | null | "withheld"; note: string };
const load = (id: string, carrier: string, cost: Load["cost"]): Load => ({ id, carrier, cost, note: `About ${id}` });
const A = load("A", "Baltic", 5100);
const B = load("B", "Sirocco", null);
const C = load("C", "Baltic", "withheld");
const D = load("D", "Pampas", 0);
const fields: GridField[] = [
  { key: "id", label: "Load", semantic: "category" },
  { key: "carrier", label: "Carrier", semantic: "category" },
  { key: "cost", label: "Cost", semantic: "money", unit: "USD", first: "ascending" },
];
const grid = (data: readonly Load[], more: Partial<ParergonGridProps> = {}) => (
  // Fields written in place at every render, as most apps do.
  <ParergonGrid id="loads" title="Loads" fields={fields.map((f) => ({ ...f }))} data={data} rowId="id" checkboxes search details={(i) => <p>{data[i]!.note}</p>} words={{ null: "Not reported", withheld: "Withheld" }} {...more} />
);
const box = (id: string) => screen.getByRole<HTMLInputElement>("checkbox", { name: `Select ${id}` });
const more = (id: string) => screen.getByRole("button", { name: `Details for ${id}` });
const ids = () => screen.getAllByRole("checkbox").map((c) => c.getAttribute("aria-label")!.slice(7)).join("");
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);

it("keeps the selection and the open rows with their records through new data, a sort and a search", async () => {
  const { rerender } = render(grid([A, B, C, D]));
  await userEvent.click(box("A"));
  await userEvent.click(box("C"));
  await userEvent.click(more("B"));
  expect(screen.getByText("2 selected")).toBeTruthy();
  rerender(grid([D, C, { ...B, note: "Released" }, A]));
  expect(ids()).toBe("DCBA");
  expect([box("A").checked, box("B").checked, box("C").checked, box("D").checked]).toEqual([true, false, true, false]);
  expect(screen.getByText("Released")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Cost" }));
  expect(ids()).toBe("DACB");
  expect(more("B").getAttribute("aria-expanded")).toBe("true");
  await userEvent.type(screen.getByRole("searchbox", { name: "Search Loads" }), "baltic");
  expect(ids()).toBe("AC");
  await userEvent.clear(screen.getByRole("searchbox"));
  await userEvent.type(screen.getByRole("searchbox"), "sirocco");
  expect(screen.getByText("2 selected")).toBeTruthy();
  expect(screen.getByText("2 of them hidden by the filter")).toBeTruthy();
  await clean();
});

it("lets a record go with what was done to it, so one that comes back is new", async () => {
  const { rerender } = render(grid([A, B]));
  await userEvent.click(box("B"));
  await userEvent.click(more("B"));
  rerender(grid([A]));
  expect(screen.getByText("0 selected")).toBeTruthy();
  rerender(grid([A, B]));
  expect(box("B").checked).toBe(false);
  expect(more("B").getAttribute("aria-expanded")).toBe("false");
});

it("keeps focus on the same control of the same record while rows change places", async () => {
  const { rerender } = render(grid([A, B, C, D]));
  for (const control of [() => box("A"), () => more("D")]) {
    act(() => control().focus());
    rerender(grid([D, C, B, A]));
    expect(document.activeElement).toBe(control());
    rerender(grid([C, A, D, B]));
    expect(document.activeElement).toBe(control());
  }
});

it("moves the one cell Tab reaches with its record, and works a row from the keyboard", async () => {
  const { rerender } = render(grid([A, B, C, D]));
  const cell = (id: string) => screen.getByRole("gridcell", { name: id });
  await userEvent.click(cell("B"));
  rerender(grid([D, C, B, A]));
  expect(cell("B").tabIndex).toBe(0);
  act(() => cell("B").focus());
  await userEvent.keyboard(" ");
  expect(box("B").checked).toBe(true);
  await userEvent.keyboard("{Enter}");
  expect(more("B").getAttribute("aria-expanded")).toBe("true");
  // A box has its own Space: once, not twice.
  act(() => box("B").focus());
  await userEvent.keyboard(" ");
  expect(box("B").checked).toBe(false);
});

it("gives what is above it the rows it shows, so a total never disagrees with them", async () => {
  render(grid([A, B, C, D], { summary: ({ table, rows }) => <output>{workOut(table, "cost", rows, "sum").how}</output> }));
  const said = () => document.querySelector("output")!.textContent;
  expect(said()).toBe("Sum of 2 of 4 rows, 1 not reported, 1 withheld");
  await userEvent.type(screen.getByRole("searchbox"), "Baltic");
  expect(said()).toBe("Sum of 1 of 2 rows, 1 withheld");
});

it("tells rows with the same id apart, and speaks in the host's words", async () => {
  render(grid([A, { ...A, carrier: "Pampas" }], { labels: { select: (r) => `W\u00e4hle ${r}`, selected: (n) => `${n} gew\u00e4hlt`, sortBy: (c) => `Nach ${c}` } }));
  const boxes = screen.getAllByRole<HTMLInputElement>("checkbox", { name: "W\u00e4hle A" });
  await userEvent.click(boxes[1]!);
  expect(boxes.map((b) => b.checked)).toEqual([false, true]);
  expect(screen.getByText("1 gew\u00e4hlt")).toBeTruthy();
  expect(within(screen.getByRole("columnheader", { name: "Cost" })).getByRole("button", { name: "Nach Cost" })).toBeTruthy();
});

it("without ids, new data clears the selection, and a sort does not", async () => {
  const plain = (data: readonly Load[]) => <ParergonGrid id="loads" title="Loads" fields={fields} data={data} words={{ null: "\u2014", withheld: "\u2014" }} />;
  const { rerender } = render(plain([A, B, C, D]));
  await userEvent.click(screen.getByRole("gridcell", { name: "A" }));
  await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}");
  expect(screen.getByText("2 selected")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Cost" }));
  expect(screen.getAllByRole("row", { selected: true }).map((r) => r.textContent![0])).toEqual(["A", "B"]);
  rerender(plain([D, C]));
  expect(screen.queryByText(/selected/)).toBeNull();
});

it("leaves focus with a field that takes it as a row opens", async () => {
  render(grid([A, B], { details: (i) => <input aria-label={`Note on ${i}`} autoFocus /> }));
  await userEvent.click(more("B"));
  expect(document.activeElement).toBe(screen.getByLabelText("Note on 1"));
});
