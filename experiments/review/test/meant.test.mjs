/** What was meant, and not only what was asked. Most of these were found by reading the code for that. */
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { FOR_VIEW, front } from "../src/front.mjs";
import { labelsOf } from "../src/labels.mjs";
import { practice, REPO, RULES } from "../src/practice.mjs";
import { rulesFrom } from "../src/rules.mjs";

async function set({ trouble, now, rules = null } = {}) {
  const folder = mkdtempSync(join(tmpdir(), "review-"));
  const repo = practice({ file: join(folder, "practice.json"), trouble, rules });
  const behind = new Client({ name: "front", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await repo.server.connect(b); await behind.connect(a);
  const { server } = front({ client: behind, html: () => "", folder: join(folder, "proposals"), patience: 250, now });
  const app = new Client({ name: "chat", version: "1" });
  const [c, d] = InMemoryTransport.createLinkedPair();
  await server.connect(d); await app.connect(c);
  const call = (name, args) => app.callTool({ name, arguments: args });
  const page = async (name, p, more = {}) => { const r = await call(name, { id: p.id, key: p.key, ...more }); assert.ok(!r.isError, r.content[0].text); return JSON.parse(r.content[0].text); };
  const propose = async (...changes) => { const r = await call("propose_changes", { repo: REPO, changes }); return { r, p: r._meta?.[FOR_VIEW] }; };
  const sign = (p, rows = p.rows) => page("sign_changes", p, { rows: rows.map((r) => ({ issue: r.issue, after: r.after })) });
  const ended = async (p) => { for (let i = 0; i < 200; i++) { const s = await page("look_at_changes", p); if (s.state === "done") return s.rows; await new Promise((r) => setTimeout(r, 10)); } throw new Error("It did not end"); };
  const signed = async (p, rows) => { await sign(p, rows); return ended(p); };
  const undo = async (p) => { const r = await call("propose_undo", { id: p.id }); return { r, p: r._meta?.[FOR_VIEW] }; };
  const fresh = async () => { const t = (await call("whats_new", { repo: REPO })).content[0].text; return t.includes("\n") ? JSON.parse(t.slice(t.indexOf("\n"))).map((i) => i.issue) : []; };
  return { call, page, propose, sign, ended, signed, undo, fresh, repo };
}
const no = (r, about) => { assert.ok(r.isError, "it was let through"); assert.match(r.content[0].text, about); };

test("a label that is there already does not make up for one that may not come", async () => {
  const { propose, repo } = await set({ rules: RULES });
  repo.issue(101).labels = ["needs-info", "documentation"];
  no((await propose({ issue: 101, add: ["missing", "documentation"], remove: ["needs-info"] })).r, /allow none/);
  assert.deepEqual((await propose({ issue: 101, add: ["documentation"], remove: ["needs-info"] })).p.rows[0].after, ["documentation"]);
});
test("one for one: if the old label may not go, the new one does not come beside it", async () => {
  const { propose, repo } = await set({ rules: "version: 1\nprotect: {labels: ['priority: low']}" });
  repo.issue(101).labels = ["priority: low"];
  const { r, p } = await propose({ issue: 101, add: ["priority: high"], remove: ["priority: low"] }, { issue: 102, add: ["documentation"] });
  assert.deepEqual(p.rows.map((x) => x.issue), [102]);
  assert.match(r.content[0].text, /#101 stays as it is/);
});
test("a second undo leaves what a person decided after the first, and an undo of the undo opens it again", async () => {
  const { propose, signed, undo, repo } = await set();
  const { p } = await propose({ issue: 101, add: ["bug"] }, { issue: 102, add: ["documentation"] });
  await signed(p);
  const first = (await undo(p)).p;
  await signed(first, first.rows.filter((r) => r.issue === 101));
  repo.issue(101).labels = ["bug"];
  assert.deepEqual((await undo(p)).p.rows.map((r) => r.issue), [102], "only what was not undone yet");
  repo.issue(101).labels = [];
  const redo = (await undo(first)).p;
  await signed(redo);
  assert.deepEqual((await undo(p)).p.rows.map((r) => r.issue), [101, 102]);
});
test("an issue that says something else since is not changed, and is looked at again", async () => {
  const { propose, sign, ended, fresh, repo } = await set();
  const { p } = await propose({ issue: 101, add: ["bug"] }, { issue: 102, add: ["documentation"] });
  repo.issue(101).body = "It was my own mistake. Sorry.";
  assert.ok((await fresh()).includes(101), "also while the list still waits");
  await sign(p);
  assert.deepEqual((await ended(p)).map((r) => r.end), ["skipped", "done"]);
  assert.deepEqual(repo.writes.map((w) => w.issue), [102]);
  const left = await fresh();
  assert.ok(left.includes(101) && !left.includes(102));
});
test("a comment since does not stand in the way of an undo", async () => {
  const { propose, signed, undo, sign, ended, repo } = await set();
  const { p } = await propose({ issue: 101, add: ["bug"] });
  await signed(p);
  const back = (await undo(p)).p;
  repo.issue(101).comments = 3;
  await sign(back);
  assert.equal((await ended(back))[0].end, "done");
});
test("where no new labels are allowed, one that was deleted since is not made again", async () => {
  const { propose, call, repo } = await set({ rules: RULES });
  const { p } = await propose({ issue: 101, add: ["bug"] });
  repo.hooks.gone = ["bug"];
  no(await call("sign_changes", { id: p.id, key: p.key, rows: p.rows }), /"bug" is not there any more/);
  assert.equal(repo.writes.length, 0);
});
test("what could not be carried out is new again the next day", async () => {
  const { propose, signed, fresh } = await set({ trouble: { 101: "refuse", 103: "silent" } });
  const { p } = await propose({ issue: 101, add: ["bug"] }, { issue: 102, add: ["documentation"] }, { issue: 103, add: ["bug"] });
  await signed(p);
  assert.deepEqual((await fresh()).filter((n) => n < 104).sort(), [101, 103]);
});
test("a write that could not be read back is not known, and is not said to be wrong", async () => {
  const { propose, signed, undo, repo } = await set();
  const { p } = await propose({ issue: 101, add: ["bug"] }, { issue: 102, add: ["documentation"] });
  repo.hooks.blind = (i, writes) => i.number === 101 && writes.length > 0;
  const [row] = await signed(p);
  assert.equal(row.end, "unknown");
  assert.match(row.note, /could not be read after/);
  const back = await undo(p);
  assert.match(back.r.content[0].text, /How #101 ended was never known/);
  assert.deepEqual([back.p.unsure, back.p.rows.map((r) => r.issue)], [[101], [102]]);
});
test("a change that somebody else made first is theirs, and is not undone", async () => {
  const { propose, signed, call } = await set({ trouble: { 101: "overtaken" } });
  const { p } = await propose({ issue: 101, add: ["bug"] });
  const [row] = await signed(p);
  assert.deepEqual([row.end, /Somebody else/.test(row.note)], ["skipped", true]);
  no(await call("propose_undo", { id: p.id }), /nothing to undo/);
});
test("stop holds for a change that was looked at and not yet sent", async () => {
  const { propose, sign, ended, page, repo } = await set();
  const { p } = await propose({ issue: 101, add: ["bug"] }, { issue: 102, add: ["documentation"] });
  let go;
  repo.hooks.read = () => new Promise((r) => { go = r; });
  await sign(p);
  while (!go) await new Promise((r) => setTimeout(r, 5));
  await page("stop_changes", p);
  repo.hooks.read = undefined; go();
  assert.deepEqual((await ended(p)).map((r) => r.end), ["skipped", "skipped"]);
  assert.equal(repo.writes.length, 0);
});
test("rules that get looser do not bring an old list back, and stricter ones end it", async () => {
  let time = Date.now();
  const { propose, call, repo } = await set({ now: () => time, rules: "version: 1\nreview: {expires_in: 2h}" });
  const { p } = await propose({ issue: 101, add: ["bug"] });
  const sign = () => call("sign_changes", { id: p.id, key: p.key, rows: p.rows });
  time += 90 * 60_000;
  repo.rule("version: 1\nreview: {expires_in: 1h}");
  no(await sign(), /more than 1 hour old/);
  time += 60 * 60_000;
  repo.rule("version: 1");
  no(await sign(), /more than 2 hours old/);
});
test("a rule with nothing after it is a slip, and stops everything", () => {
  for (const bad of ["version: 1\nprotect:", "version: 1\nprotect:\n  labels:", "version: 1\nlimits:", "version: 1\nreview:"]) assert.throws(() => rulesFrom(bad), /cannot be used/, bad);
  assert.deepEqual(rulesFrom("version: 1\nprotect: {labels: []}").protect, []);
});
test("a full page without a word on more is not taken for all, and no labels at all is no fault", async () => {
  const list = (n) => async () => ({ content: [{ type: "text", text: JSON.stringify(Array.from({ length: n }, (_, i) => ({ name: `l${i}` }))) }] });
  assert.equal(await labelsOf(list(100)).all("a/b"), null);
  assert.equal((await labelsOf(list(99)).all("a/b")).length, 99);
  const one = (v) => labelsOf(async () => ({ content: [{ type: "text", text: JSON.stringify(v) }] })).read("a/b", 7);
  assert.deepEqual((await one({ number: 7, title: "x" })).labels, [], "GitHub leaves the field out");
  await assert.rejects(one({ number: 7, title: "x", labels: "bug" }));
  await assert.rejects(one({ number: 7 }));
});
test("what was edited is there when the list is opened again, and decides nothing", async () => {
  const { propose, page, call, sign, ended, repo } = await set();
  const { p } = await propose({ issue: 101, add: ["bug"] }, { issue: 102, add: ["documentation"] });
  await page("keep_draft", p, { rows: [{ issue: 101, on: true, after: ["question", "made up"] }, { issue: 102, on: false, after: ["documentation"] }, { issue: 999, after: [] }] });
  const again = (await call("open_changes", { id: p.id }))._meta[FOR_VIEW];
  assert.deepEqual(again.draft, [{ issue: 101, on: true, after: ["question"] }, { issue: 102, on: false, after: ["documentation"] }]);
  assert.equal(repo.writes.length, 0);
  no(await call("keep_draft", { id: p.id, key: "x", rows: [] }), /Only the page/);
  await sign(again); await ended(again);
  no(await call("keep_draft", { id: p.id, key: p.key, rows: [] }), /signed already/);
});
test("a no to all writes nothing, is remembered, and cannot be signed after", async () => {
  const { propose, page, call, fresh, repo } = await set();
  const { p } = await propose({ issue: 101, add: ["bug"] }, { issue: 102, add: ["documentation"] });
  no(await call("decline_changes", { id: p.id, key: "x" }), /Only the page/);
  assert.equal((await page("decline_changes", p)).state, "declined");
  no(await call("sign_changes", { id: p.id, key: p.key, rows: p.rows }), /turned down/);
  no((await propose({ issue: 101, add: ["bug"] })).r, /turned this down/);
  assert.ok(!(await fresh()).some((n) => n < 103));
  assert.match((await call("check_changes", { id: p.id })).content[0].text, /turned down all.*Nothing is changed/);
  assert.match((await call("check_changes", {})).content[0].text, /2 proposed, all turned down/);
  no(await call("propose_undo", { id: p.id }), /nothing to undo/);
  assert.equal((await call("open_changes", { id: p.id }))._meta[FOR_VIEW].state, "declined");
  repo.issue(101).comments = 1;
  assert.equal((await propose({ issue: 101, add: ["bug"] })).p.rows.length, 1);
  assert.equal(repo.writes.length, 0);
});
