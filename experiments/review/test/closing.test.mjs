/** Ways in which closing can go wrong although the state fits: each was found by reading the code for it, and happened before it was mended. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { no, set } from "./kit.mjs";

test("an undo does not open an issue that people opened and closed again since", async () => {
  const { propose, signed, undo, repo } = await set();
  const { p } = await propose({ issue: 113, close: "completed", add: ["question"] }, { issue: 132, close: "not_planned" });
  await signed(p);
  repo.issue(113).closed_at = "2027-01-02T10:00:00Z";
  const { r, p: back } = await undo(p);
  assert.deepEqual(back.rows.map((x) => x.issue), [132]);
  assert.match(r.content[0].text, /#113 was opened and closed again since/);
  // The same after the way back was proposed.
  repo.issue(132).closed_at = "2027-01-02T11:00:00Z";
  const [row] = await signed(back);
  assert.equal(row.end, "skipped");
  assert.match(row.note, /opened and closed again since/);
  assert.equal(repo.issue(132).state, "CLOSED");
  no((await undo(p)).r, /closed again since/);
});
test("what goes with a closing does not come without it", async () => {
  const { propose, repo } = await set({ rules: "version: 1\nprotect:\n  labels: [security]" });
  no((await propose({ issue: 110, close: "completed", add: ["documentation"], remove: ["question"] })).r, /protected label/);
  const { r, p } = await propose({ issue: 110, close: "completed", add: ["documentation"] }, { issue: 101, add: ["bug"] });
  assert.deepEqual(p.rows.map((x) => x.issue), [101]);
  assert.match(r.content[0].text, /#110 stays as it is/);
  assert.equal(repo.writes.length, 0);
});
test("a comment that was edited since is news, and one that cannot be read closes nothing", async () => {
  const { propose, signed, repo } = await set();
  const { p } = await propose({ issue: 113, close: "completed" }, { issue: 101, add: ["bug"] });
  repo.issue(113).updated_at = "2026-12-31T09:00:00Z";
  repo.issue(101).updated_at = "2026-12-31T09:00:00Z";
  const rows = await signed(p);
  assert.deepEqual(rows.map((r) => r.end), ["skipped", "done"]);
  assert.match(rows[0].note, /Something happened on it since/);
  repo.hooks.mute = true;
  no((await propose({ issue: 126, close: "completed" })).r, /126 \(its comments could not be read/);
});
test("work that began since keeps an issue open", async () => {
  const { propose, signed, repo } = await set();
  const { p } = await propose({ issue: 113, close: "completed" }, { issue: 109, close: "not_planned" });
  repo.issue(113).assignees = [{ login: "noor" }];
  const rows = await signed(p);
  assert.deepEqual(rows.map((r) => r.end), ["skipped", "done"], "what was known when it was signed does not stop it");
  assert.match(rows[0].note, /Assigned to noor/);
  assert.equal(repo.issue(113).state, "OPEN");
});
test("a pull request is no issue", async () => {
  const { propose, signed, repo } = await set();
  const { p } = await propose({ issue: 126, close: "completed" });
  for (const mark of [{ html_url: "https://github.com/harbour-notes/app/pull/113" }, { pull_request: {} }]) {
    Object.assign(repo.issue(113), { html_url: undefined, pull_request: undefined }, mark);
    no((await propose({ issue: 113, close: "completed" })).r, /pull request/);
  }
  repo.issue(126).html_url = "https://github.com/harbour-notes/app/pull/126";
  assert.equal((await signed(p))[0].end, "failed");
  assert.equal(repo.writes.length, 0);
});
test("an answer that got lost is told, also when the issue is as it was signed", async () => {
  const { propose, signed } = await set({ trouble: { 113: "silent after" } });
  const [row] = await signed((await propose({ issue: 113, close: "completed" })).p);
  assert.equal(row.end, "done");
  assert.match(row.note, /No answer came/);
});
test("a closing without a reason is not taken for completed", async () => {
  const { propose, signed, call, repo } = await set();
  repo.hooks.wrote = (i) => { delete i.state_reason; };
  const { p } = await propose({ issue: 113, close: "completed" });
  const [row] = await signed(p);
  assert.equal(row.end, "unknown");
  assert.match(row.note, /GitHub does not say why/);
  const { p: more } = await propose({ issue: 113, add: ["question"] });
  await signed(more);
  assert.match((await call("check_changes", { id: more.id })).content[0].text, /#113 enhancement, closed, question/);
});
