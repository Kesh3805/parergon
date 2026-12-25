import { expect, it } from "vitest";
import { columnize, columnRoom, identify, rowPlaces, spanText } from "../src/grid/index.js";

it("tells a row that repeats an id, or has none, by its place", () => {
  expect(identify([{ id: "a" }, { id: "a" }, {}, { id: 7 }], "id", 4).ids).toEqual(["a", 1, 2, "7"]);
});

it("finds a row from a height and a height from a row, with rows open between", () => {
  const { yOf, rowAt } = rowPlaces([{ id: "b", at: 1, h: 64 }, { id: "d", at: 3, h: 30 }], 40);
  expect([0, 1, 2, 3, 4].map(yOf)).toEqual([0, 40, 144, 184, 254]);
  for (let row = 0; row < 6; row++) expect(rowAt(yOf(row))).toBe(row);
  expect(rowAt(143)).toBe(1);
});

it("never takes room back from a column, and names a selection by its ends or its rows", () => {
  const read = (names: string[]) => {
    const r = columnize("t", [{ key: "n", label: "N", semantic: "category" }], names.map((n) => ({ n })));
    if (!r.ok) throw new Error(r.reason);
    return r.table;
  };
  const wide = columnRoom(read(["A name that is long"]));
  expect(columnRoom(read(["A"]), wide)).toEqual(wide);
  const t = read(["A", "B", "C", "D", "E"]);
  const order = Uint32Array.of(0, 1, 2, 3, 4);
  expect(spanText(t, order, Uint32Array.of(1, 2, 3))).toBe("3 rows, from B to D");
  expect(spanText(t, order, Uint32Array.of(0, 2, 3, 4))).toBe("4 rows, A, C, D and others");
});
