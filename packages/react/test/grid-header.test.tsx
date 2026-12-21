/** The grid's header: filters that say what they keep, and columns the reader can widen. */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, expect, it, vi } from "vitest";
import { ParergonGrid, type FieldSpec } from "../src/grid/index.js";

afterEach(cleanup);
const fields: FieldSpec[] = [
  { key: "store", label: "Store", semantic: "category" },
  { key: "revenue", label: "Revenue", semantic: "money", unit: "USD" },
];
const rows = ["North 1", "South 2", "North 3", "East 4"].map((store, i) => ({ store, revenue: [120, 80, 60, 200][i] }));
const count = () => document.querySelector(".prg-dgrid-count")!.textContent;
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);

it("filters from the header, says how many rows are left, and clears", async () => {
  render(<ParergonGrid id="s" title="Stores" fields={fields} data={rows} />);
  fireEvent.click(screen.getByRole("button", { name: "Filter" }));
  await act(async () => void fireEvent.change(screen.getByRole("searchbox", { name: "Store contains" }), { target: { value: "north" } }));
  expect(count()).toBe("2 of 4 rows");
  await act(async () => void fireEvent.change(screen.getByRole("textbox", { name: "Revenue, lowest" }), { target: { value: "$100" } }));
  expect(count()).toBe("1 of 4 rows");
  await clean();
  await act(async () => void fireEvent.change(screen.getByRole("textbox", { name: "Revenue, lowest" }), { target: { value: "5000" } }));
  expect(screen.getByRole("note").textContent).toBe("No rows match these filters.");
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  await act(async () => {});
  expect(count()).toBe("4 rows");
});

it("a figure that is not a number is left out, never guessed at", async () => {
  render(<ParergonGrid id="s" title="Stores" fields={fields} data={rows} />);
  fireEvent.click(screen.getByRole("button", { name: "Filter" }));
  await act(async () => void fireEvent.change(screen.getByRole("textbox", { name: "Revenue, lowest" }), { target: { value: "lots" } }));
  expect(count()).toBe("4 rows");
});

it("a question about selected rows says which filters the reader had", async () => {
  const onAsk = vi.fn();
  render(<ParergonGrid id="s" title="Stores" fields={fields} data={rows} onAsk={onAsk} />);
  fireEvent.click(screen.getByRole("button", { name: "Filter" }));
  await act(async () => void fireEvent.change(screen.getByRole("searchbox", { name: "Store contains" }), { target: { value: "North" } }));
  fireEvent.click(screen.getAllByRole("gridcell")[0]!);
  fireEvent.click(screen.getAllByRole("gridcell")[2]!, { shiftKey: true });
  fireEvent.click(screen.getByRole("button", { name: /Ask about/ }));
  expect(onAsk.mock.calls[0]![0].context).toContain('Only rows where Store contains "North" were shown');
});

it("a column's edge widens it from the keys, within bounds, and Enter gives the room back", () => {
  render(<ParergonGrid id="s" title="Stores" fields={fields} data={rows} />);
  const edge = screen.getByRole("separator", { name: "Store column width" });
  const head = () => (document.querySelector(".prg-dgrid-columns") as HTMLElement).style.gridTemplateColumns;
  expect(head()).toBe("minmax(120px, 1fr) minmax(120px, 1fr)");
  fireEvent.keyDown(edge, { key: "End" });
  expect(head()).toBe("640px minmax(120px, 1fr)");
  expect(edge.getAttribute("aria-valuenow")).toBe("640");
  fireEvent.keyDown(edge, { key: "ArrowRight" });
  expect(edge.getAttribute("aria-valuenow")).toBe("640");
  fireEvent.keyDown(edge, { key: "Enter" });
  expect(head()).toBe("minmax(120px, 1fr) minmax(120px, 1fr)");
  expect(edge.getAttribute("aria-valuetext")).toBe("Shares the room");
});

it("takes a column table, such as an Arrow table, as it is", () => {
  const cols: Record<string, unknown[]> = { store: ["A", "B"], revenue: [10n, 20n] };
  render(<ParergonGrid id="s" title="Stores" fields={fields} data={{ numRows: 2, getChild: (k: string) => ({ get: (i: number) => cols[k]![i] }) }} />);
  expect(count()).toBe("2 rows");
  expect(screen.getByRole("gridcell", { name: "$20" })).toBeTruthy();
});
