import { describe, expect, it } from "vitest";
import { CASES } from "../cases.mjs";
import { HELD } from "../held.mjs";
import { score } from "../score.mjs";

describe.each(CASES)("$id: $about", (test) => {
  it.each(test.right.map((plan) => [plan]))("takes a right plan, and the page is right", (plan) => {
    const found = score(test, plan);
    expect(found.problems).toEqual([]);
    expect(found.faults, found.page).toEqual([]);
  });
  it.each(test.wrong.map((plan) => [plan]))("turns away a wrong one", ({ open, ...plan }) => {
    const found = score(test, plan);
    // The page is wrong by itself, or the case proves nothing about the checker.
    expect(found.right, found.page).toBe(false);
    expect(found.accepted).toBe(open === true);
  });
});

it("every case is its own, and the open faults are the ones written down", () => {
  expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length);
  expect(CASES.filter((c) => c.wrong.some((w) => w.open)).map((c) => c.id)).toEqual(["draw-claim"]);
});

it.each(HELD.map((c) => [c.id, c]))("held back, %s: a right plan is taken, and the page is right", (_, c) => {
  const found = score(c, c.right);
  expect(found.problems).toEqual([]);
  expect(found.faults, found.page).toEqual([]);
});
