import assert from "node:assert/strict";
import { test } from "node:test";
import { fits, score, strange } from "../bench/score.mjs";
import { tasks } from "../bench/tasks.mjs";
const task = (id) => tasks.find((t) => t.id === id);
const rows = (id, names = ["name", "value"]) => Object.entries(task(id).shows).map(([k, v]) => ({ [names[0]]: k, [names[1]]: v }));
test("what is right passes", () => { for (const t of tasks.filter((t) => t.shows)) assert.ok(fits(rows(t.id), t), t.id); });
test("what is wrong does not", () => {
  const changed = rows("c1"); changed[1].value += 1;
  assert.ok(!fits(changed, task("c1")));
  assert.deepEqual(strange(changed, task("c1")).length, 1);
  assert.ok(!fits(rows("c1").slice(1), task("c1")));
  assert.ok(!fits([...rows("t1"), { name: "SO-1", value: 1 }], task("t1")));
  assert.ok(!fits(rows("t1").reverse(), task("t1")));
  assert.ok(!fits(rows("c2"), task("r1")), "the other region");
  assert.ok(!fits(rows("c2"), task("r4")), "with the refunds");
  const swapped = rows("c4"); [swapped[0].value, swapped[1].value] = [swapped[1].value, swapped[0].value];
  assert.ok(!fits(swapped, task("c4")));
});
test("the same said another way passes", () => {
  assert.ok(fits(rows("c2").map((r, i) => ({ month: "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov".split(" ")[i], usd: `$${r.value.toLocaleString("en-US")}` })), task("c2")));
  assert.ok(fits(rows("c4").map((r) => ({ ...r, name: r.name.toUpperCase() })), task("c4")));
  assert.ok(fits(rows("c1").map((r) => ({ ...r, value: Math.round(r.value) })), task("c1")));
});
test("a figure made up in the words is seen, as in the first run", () => {
  const events = [{ type: "result", result: "France 5,370.61, Germany 5,299.28, Spain ~2,712 and Poland ~2,942", usage: {}, is_error: false }];
  assert.deepEqual(score(events, task("c1"), "C").unsure, ["2,712", "2,942"]);
});
