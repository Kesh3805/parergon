/** A grid whose cells may have no figure, and why: the words, the totals and the search. */
import { expect, it } from "vitest";
import { cellText, column, columnize, firstWay, groupRows, pressSort, searchIndex, sortIndex, workOut, type GridField } from "../src/grid/index.js";

const fields: GridField[] = [
  { key: "id", label: "Load", semantic: "category" },
  { key: "cost", label: "Cost", semantic: "money", unit: "USD", first: "ascending" },
  { key: "late", label: "Hours late", semantic: "count" },
];
const rows = [
  { id: "A", cost: 5100, late: 12 },
  { id: "B", cost: null, late: 0 },
  { id: "C", cost: "withheld", late: null },
  { id: "D", cost: 0, late: 3 },
  { id: "E", cost: "pending", late: 2 },
];
const words = { null: "Not reported", withheld: "Withheld", pending: "Loading\u2026" };
const read = (data: unknown = rows, w = words) => {
  const r = columnize("loads", fields, data, w);
  if (!r.ok) throw new Error(r.reason);
  return r.table;
};
const all = [0, 1, 2, 3, 4];

it("shows why a figure is not there in the host's words, and zero as zero", () => {
  const cost = column(read(), "cost")!;
  expect(all.map((i) => cellText(cost, i))).toEqual(["$5,100", "Not reported", "Withheld", "$0", "Loading\u2026"]);
});

it("still refuses a word nobody listed, and one that only looks inherited", () => {
  expect(columnize("loads", fields, rows, { null: "Not reported" })).toMatchObject({ ok: false });
  expect(columnize("loads", fields, [{ id: "A", cost: "constructor", late: 1 }], words)).toMatchObject({ ok: false });
});

it("works a total out from figures alone, and says what was left out", () => {
  const t = read();
  expect(workOut(t, "cost", all, "sum")).toMatchObject({ value: 5100, text: "$5,100", used: 2, of: 5, how: "Sum of 2 of 5 rows, 1 not reported, 1 withheld, 1 loading" });
  expect(workOut(t, "late", all, "average")).toMatchObject({ value: 4.25, used: 4 });
  const none = workOut(t, "cost", [1, 2], "sum");
  expect(none).toMatchObject({ text: "\u2014", how: "Sum of 0 of 2 rows, 1 not reported, 1 withheld" });
  expect(none.value).toBeUndefined();
});

it("sorts the way its field asks first, with every word after every figure", () => {
  const t = read();
  const cost = column(t, "cost")!;
  expect(firstWay(cost)).toBe("ascending");
  const up = pressSort([], cost, false);
  expect([...sortIndex(t, up)].slice(0, 2)).toEqual([3, 0]);
  expect([...sortIndex(t, pressSort(up, cost, false))].slice(0, 2)).toEqual([0, 3]);
});

it("searches what the reader sees, in any column, and within rows already kept", () => {
  const t = read();
  expect([...searchIndex(t, " WITHHELD ")]).toEqual([2]);
  expect([...searchIndex(t, "5,1")]).toEqual([0]);
  expect(searchIndex(t, "").length).toBe(5);
  expect([...searchIndex(t, "a", Uint32Array.from([3, 4]))]).toEqual([4]);
});

it("groups rows by what a column says, in the order they are met", () => {
  const t = read([...rows, { id: "A", cost: 1, late: 1 }]);
  expect([...groupRows(t, "id", [5, 1, 0])]).toEqual([["A", [5, 0]], ["B", [1]]]);
  expect(groupRows(t, "nothing", [1]).size).toBe(0);
});
