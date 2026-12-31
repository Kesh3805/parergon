import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { FOR_VIEW, front, VIEW } from "../src/front.mjs";
import { rulesFrom } from "../src/rules.mjs";
import { practice, REPO, RULES } from "../src/practice.mjs";

/** A chat app, the front, and the practice repository, each talking to the next as they would. */
async function set({ trouble, now, only, more, rules = null, folder = mkdtempSync(join(tmpdir(), "review-")) } = {}) {
  const repo = practice({ file: join(folder, "practice.json"), trouble, rules, more });
  const behind = new Client({ name: "front", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await repo.server.connect(b); await behind.connect(a);
  const { server } = front({ client: behind, html: () => "<html></html>", folder: join(folder, "proposals"), patience: 250, now, only });
  const app = new Client({ name: "chat", version: "1" });
  const [c, d] = InMemoryTransport.createLinkedPair();
  await server.connect(d); await app.connect(c);
  const call = (name, args) => app.callTool({ name, arguments: args });
  const propose = async (changes, more = {}) => { const r = await call("propose_changes", { repo: REPO, changes, ...more }); return { r, p: r._meta?.[FOR_VIEW] }; };
  const sign = (p, rows = p.rows) => call("sign_changes", { id: p.id, key: p.key, rows: rows.map((r) => ({ issue: r.issue, after: r.after })) });
  const ended = async (p) => { for (let i = 0; i < 200; i++) { const s = JSON.parse((await call("look_at_changes", { id: p.id, key: p.key })).content[0].text); if (s.state === "done") return Object.fromEntries(s.rows.map((x) => [x.issue, x.end])); await new Promise((r) => setTimeout(r, 10)); } throw new Error("It did not end"); };
  return { app, call, propose, sign, ended, repo, folder };
}
const three = [{ issue: 101, add: ["bug"] }, { issue: 103, add: ["bug", "priority: high"], remove: ["needs-info"] }, { issue: 104, add: ["enhancement"] }];
const no = (r, about) => { assert.ok(r.isError, "it was let through"); assert.match(r.content[0].text, about); };

test("the assistant finds reading and proposing, and no tool that writes or signs", async () => {
  const { app, call, repo } = await set();
  const { tools } = await app.listTools();
  assert.deepEqual(tools.filter((t) => !t._meta?.ui?.visibility || t._meta.ui.visibility.includes("model")).map((t) => t.name).sort(), ["check_changes", "issue_read", "list_issues", "list_label", "open_changes", "propose_changes", "propose_undo", "whats_new", "whats_quiet"]);
  no(await call("issue_write", { method: "update", owner: "harbour-notes", repo: "app", issue_number: 101, labels: ["x"] }), /kept back/);
  assert.equal(repo.writes.length, 0);
  assert.equal((await app.readResource({ uri: VIEW })).contents[0].mimeType, "text/html;profile=mcp-app");
});
test("a proposal changes nothing, and its key is only where the page looks", async () => {
  const { propose, repo, folder } = await set();
  const { r, p } = await propose(three);
  assert.equal(p.rows.length, 3);
  assert.deepEqual({ ...p.rows[1], about: 0 }, { about: 0, issue: 103, title: "Notes are gone after signing in on a second phone", before: ["needs-info"], after: ["bug", "priority: high"], why: "" });
  assert.equal(repo.writes.length, 0);
  assert.ok(!JSON.stringify([r.content, r.structuredContent ?? ""]).includes(p.key));
  for (const f of readdirSync(join(folder, "proposals"))) assert.ok(!readFileSync(join(folder, "proposals", f), "utf8").includes(p.key), "the key is kept in a file");
});
test("nobody signs without the key", async () => {
  const { propose, call, repo } = await set();
  const { p } = await propose(three);
  for (const key of [undefined, "", "x".repeat(32), p.key.slice(1), { toString: () => p.key }]) no(await call("sign_changes", { id: p.id, key, rows: p.rows }), /Only the page/);
  no(await call("sign_changes", { id: "../../etc", key: p.key, rows: p.rows }), /no such/);
  const other = (await propose([{ issue: 105, add: ["priority: low"] }])).p;
  no(await call("sign_changes", { id: p.id, key: other.key, rows: p.rows }), /Only the page/);
  assert.equal(repo.writes.length, 0);
});
test("what is signed is what is written: left out, edited, and nothing else", async () => {
  const { propose, sign, ended, repo, call } = await set();
  const { p } = await propose(three);
  assert.ok(!(await sign(p, [{ issue: 101, after: ["bug"] }, { issue: 103, after: ["needs-info", "bug"] }])).isError);
  assert.deepEqual(await ended(p), { 101: "done", 103: "done" });
  assert.deepEqual(repo.writes, [{ issue: 101, labels: ["bug"] }, { issue: 103, labels: ["needs-info", "bug"] }]);
  assert.deepEqual(repo.issue(104).labels, []);
  const told = (await call("check_changes", { id: p.id })).content[0].text;
  assert.match(told, /2 changed/); assert.match(told, /left out #104/); assert.match(told, /changed your proposal for #103/);
});
test("a list that was tampered with is refused whole", async () => {
  const { propose, sign, repo } = await set();
  const { p } = await propose(three);
  no(await sign(p, [{ issue: 101, after: ["bug"] }, { issue: 110, after: ["bug"] }]), /not proposed/);
  no(await sign(p, [{ issue: 101, after: ["bug"] }, { issue: 101, after: ["bug"] }]), /twice/);
  no(await sign(p, [{ issue: 101, after: ["owned"] }]), /neither in/);
  no(await sign(p, [{ issue: 101, after: [] }]), /stay as it is/);
  no(await sign(p, []), /Nothing was chosen/);
  assert.equal(repo.writes.length, 0);
});
test("a label that the repository does not have is pointed out, and its own can all be chosen", async () => {
  const { propose, sign, ended, repo } = await set();
  const { p } = await propose([{ issue: 101, add: ["bug", "crash"] }]);
  assert.deepEqual(p.fresh, ["crash"]);
  assert.ok(!(await sign(p, [{ issue: 101, after: ["bug", "priority: low"] }])).isError);
  await ended(p);
  assert.deepEqual(repo.issue(101).labels, ["bug", "priority: low"]);
});
test("signed twice, also at once and also from another process, it is written once", async () => {
  const one = await set();
  const { p } = await one.propose(three);
  const two = await set({ folder: one.folder });
  const got = await Promise.all([one.sign(p), one.sign(p), two.sign(p)]);
  assert.equal(got.filter((r) => !r.isError).length, 1);
  await one.ended(p);
  no(await one.sign(p), /already/);
  assert.equal(one.repo.writes.length + two.repo.writes.length, 3);
});
test("an issue that somebody changed meanwhile is left alone", async () => {
  const { propose, sign, ended, repo } = await set();
  const { p } = await propose(three);
  repo.issue(103).labels = ["needs-info", "legal"];
  await sign(p);
  assert.deepEqual(await ended(p), { 101: "done", 103: "skipped", 104: "done" });
  assert.deepEqual(repo.issue(103).labels, ["needs-info", "legal"]);
});
test("refused is failed, no answer is unknown and not tried again, and an answer lost after the write is found out", async () => {
  const { propose, sign, ended, repo } = await set({ trouble: { 101: "refuse", 103: "silent", 104: "silent after" } });
  const { p } = await propose([...three, { issue: 106, add: ["question"] }]);
  await sign(p);
  assert.deepEqual(await ended(p), { 101: "failed", 103: "unknown", 104: "done", 106: "done" });
  assert.deepEqual(repo.writes.map((w) => w.issue), [101, 103, 104, 106]);
});
test("a run that broke off with its process is told as it is", async () => {
  let time = Date.now();
  const one = await set({ trouble: { 101: "silent" }, now: () => time });
  const { p } = await one.propose(three);
  const file = join(one.folder, "proposals", `${p.id}.json`);
  await one.sign(p);
  for (let i = 0; i < 50 && !one.repo.writes.length; i++) await new Promise((r) => setTimeout(r, 4));
  const broken = readFileSync(file, "utf8");
  await one.ended(p);
  (await import("node:fs")).writeFileSync(file, broken);
  time += 100_000;
  assert.equal(JSON.parse((await (await set({ folder: one.folder, now: () => time })).call("look_at_changes", { id: p.id, key: p.key })).content[0].text).state, "running", "a slow run is not a dead one");
  time += 300_000;
  const two = await set({ folder: one.folder, now: () => time });
  assert.deepEqual(await two.ended(p), { 101: "unknown", 103: "skipped", 104: "skipped" });
  assert.equal(two.repo.writes.length, 0);
});
test("undo is a proposal of its own, and keeps what people did since", async () => {
  const { propose, sign, ended, repo, call } = await set();
  const { p } = await propose(three);
  no(await call("propose_undo", { id: p.id }), /nothing to undo/);
  await sign(p); await ended(p);
  repo.issue(101).labels = ["bug", "legal"];
  repo.issue(104).labels = [];
  const r = await call("propose_undo", { id: p.id });
  const back = r._meta[FOR_VIEW];
  assert.deepEqual(back.rows.map((x) => [x.issue, x.after]), [[101, ["legal"]], [103, ["needs-info"]]]);
  assert.equal(repo.writes.length, 3);
  assert.ok(!r.content[0].text.includes(back.key));
  await sign(back);
  assert.deepEqual(await ended(back), { 101: "done", 103: "done" });
  assert.deepEqual([101, 103, 104].map((n) => repo.issue(n).labels), [["legal"], ["needs-info"], []]);
  no(await call("propose_undo", { id: p.id }), /nothing left to undo/);
  no(await call("undo_changes", { id: p.id, key: "x" }), /Only the page/);
  assert.match((await call("check_changes", {})).content[0].text, new RegExp(`undoes ${p.id}: 2 of 2 changed\n${p.id}`));
});
test("after a day it can no longer be signed", async () => {
  let time = Date.now();
  const { propose, sign, repo } = await set({ now: () => time });
  const { p } = await propose(three);
  time += 25 * 60 * 60 * 1000;
  no(await sign(p), /more than 24 hours/);
  assert.equal(repo.writes.length, 0);
});
test("a proposal that makes no sense is refused with the reason, and nothing is left behind", async () => {
  const { propose, call } = await set();
  no((await propose([])).r, /at least one/);
  no((await propose([{ issue: 101, add: ["bug"] }, { issue: 101, add: ["question"] }])).r, /twice/);
  no((await propose([{ issue: 999, add: ["bug"] }])).r, /999 \(Not Found\)/);
  no((await propose([{ issue: 101, add: "bug" }])).r, /list of label names/);
  no((await propose([{ issue: 101, add: ["bug"], remove: ["Bug"] }])).r, /same label/);
  no((await propose([{ issue: 105, add: ["Bug"] }])).r, /already/);
  no((await propose(Array.from({ length: 51 }, (_, i) => ({ issue: i + 1, add: ["bug"] })))).r, /At most 50/);
  no(await call("propose_changes", { repo: "a/b/c", changes: three }), /owner\/name/);
});

test("the rules: protected and new labels are taken out and told, and the rest is proposed", async () => {
  const { propose, sign, ended, repo } = await set({ rules: RULES });
  const { r, p } = await propose([{ issue: 101, add: ["bug", "security", "crash"] }, { issue: 110, add: ["bug"], remove: ["Security", "question"] }]);
  assert.deepEqual(p.rows.map((x) => x.after), [["bug"], ["security", "bug"]]);
  assert.deepEqual(p.kept, [{ issue: 101, label: "security", why: "protected" }, { issue: 101, label: "crash", why: "new" }, { issue: 110, label: "Security", why: "protected" }]);
  assert.match(r.content[0].text, /held something back at #101, because "security" is protected/);
  no(await sign(p, [{ issue: 101, after: ["bug", "security"] }]), /protected/);
  no(await sign(p, [{ issue: 110, after: ["bug"] }]), /protected/);
  assert.equal(repo.writes.length, 0);
  await sign(p); await ended(p);
  assert.deepEqual(repo.issue(110).labels, ["security", "bug"]);
  no((await propose([{ issue: 105, add: ["security"] }])).r, /allow none of it/);
});
test("a label in place of another is one change: if the new one may not come, the old one stays", async () => {
  const { propose, sign, ended, repo } = await set({ rules: RULES });
  const swap = { issue: 103, add: ["crash"], remove: ["needs-info"] };
  no((await propose([swap])).r, /allow none of it/);
  const { r, p } = await propose([swap, { issue: 101, add: ["bug"] }]);
  assert.deepEqual(p.rows.map((x) => x.issue), [101]);
  assert.match(r.content[0].text, /#103 stays as it is/);
  await sign(p); await ended(p);
  assert.deepEqual(repo.issue(103).labels, ["needs-info"]);
  // One of two may come, or it is there already: then the old one goes.
  assert.deepEqual((await propose([{ ...swap, add: ["crash", "bug"] }])).p.rows[0].after, ["bug"]);
  assert.deepEqual((await propose([{ ...swap, add: [] }])).p.rows[0].after, []);
});
test("the rules count as they are at the signing", async () => {
  const { propose, sign, repo } = await set({ rules: RULES });
  const { p } = await propose(three);
  repo.rule("version: 1\nlimits: {changes: 2}");
  no(await sign(p), /allow 2 changes/);
  repo.rule("version: 1\nprotect: {labels: [BUG]}");
  no(await sign(p), /"bug" is protected/);
  repo.rule("version: 1\nprotekt: {labels: [bug]}");
  no(await sign(p), /"protekt", which this version does not know/);
  repo.rule(new Error("failed to get git tree: 403"));
  no(await sign(p), /could not be found out/);
  assert.equal(repo.writes.length, 0);
  repo.rule(null);
  assert.ok(!(await sign(p)).isError);
});
test("rules hold for an undo as well", async () => {
  const { propose, sign, ended, repo, call } = await set();
  const { p } = await propose(three);
  await sign(p); await ended(p);
  repo.rule("version: 1\nprotect: {labels: [bug]}");
  const back = (await call("propose_undo", { id: p.id }))._meta[FOR_VIEW];
  assert.deepEqual(back.rows.map((r) => [r.issue, r.after]), [[103, ["bug", "needs-info"]], [104, []]]);
});
test("a rules file that is not understood stops everything", () => {
  const ok = rulesFrom(RULES);
  assert.deepEqual(ok, { file: true, changes: 40, protect: ["security"], newLabels: false, closing: true, hours: 8 });
  for (const bad of ["", "limits: {changes: 3}", "version: 2", "version: 1\nlimits: {changes: 0}", "version: 1\nlimits: {changes: 500}", "version: 1\nlimits: {changes: '9'}", "version: 1\nprotect: [security]", "version: 1\nprotect: {labels: security}", "version: 1\nprotect: {labels: [1]}", "version: 1\nnew_labels: no", "version: 1\nreview: {expires_in: soon}", "version: 1\nreview: {second_approval_above: 20}", "version: 1\nversion: 1", "version: 1\nlimits: &a {changes: 3}\nprotect: *a", "- 1", "version: [1"]) assert.throws(() => rulesFrom(bad), /cannot be used/, bad);
});
test("only the repositories that the person named are changed", async () => {
  const { propose, call } = await set({ only: ["else/where"] });
  no((await propose(three)).r, /not among the repositories/);
  assert.ok(!(await call("list_issues", { owner: "harbour-notes", repo: "app" })).isError);
});

const numbers = async (call) => { const text = (await call("whats_new", { repo: REPO })).content[0].text; return { text, list: text.includes("\n") ? JSON.parse(text.slice(text.indexOf("\n"))).map((i) => i.issue).sort() : [] }; };
test("a no is kept until the issue says something new, the person asks for it, or says yes", async () => {
  const { propose, sign, ended, repo } = await set();
  const { p } = await propose(three);
  await sign(p, [{ issue: 101, after: ["bug"] }, { issue: 103, after: ["bug"] }]);
  await ended(p);
  const next = await propose([{ issue: 103, add: ["priority: high"] }, { issue: 104, add: ["Enhancement"] }, { issue: 105, add: ["priority: low"] }]);
  assert.deepEqual(next.p.rows.map((r) => r.issue), [105]);
  assert.deepEqual(next.p.kept.map((k) => [k.issue, k.how, k.label, k.why]), [[103, "add", "priority: high", "turned down"], [104, "add", "Enhancement", "turned down"]]);
  assert.match(next.r.content[0].text, /turned it down or undid it before: add "priority: high" at #103/);
  no((await propose([{ issue: 104, add: ["enhancement"] }])).r, /says? nothing new since/);
  repo.issue(104).comments = 2;
  assert.deepEqual((await propose([{ issue: 104, add: ["enhancement"] }])).p.rows.map((r) => r.issue), [104]);
  const again = (await propose([{ issue: 103, add: ["priority: high"] }], { again: true })).p;
  await sign(again); await ended(again);
  repo.issue(103).labels = ["bug"];
  assert.equal((await propose([{ issue: 103, add: ["priority: high"] }])).p.rows.length, 1);
});
test("what was undone does not come back by itself, and an undo is never held back", async () => {
  const { propose, sign, ended, call } = await set();
  const { p } = await propose(three);
  await sign(p); await ended(p);
  const back = (await call("propose_undo", { id: p.id }))._meta[FOR_VIEW];
  await sign(back); await ended(back);
  const { r } = await propose(three);
  no(r, /undid it before/);
  const redo = (await call("propose_undo", { id: back.id }))._meta[FOR_VIEW];
  assert.equal(redo.rows.length, 3);
});
test("what is new: not what was signed or found fine, and again what changed", async () => {
  const { propose, sign, ended, repo, call } = await set();
  assert.equal((await numbers(call)).list.length, 40);
  const { p } = await propose(three, { fine: [105, 123] });
  assert.equal(p.fine, 2);
  const waiting = await numbers(call);
  assert.equal(waiting.list.length, 35);
  assert.match(waiting.text, /5 are in a proposal that still waits/);
  await sign(p, p.rows.slice(1)); await ended(p);
  assert.equal((await numbers(call)).list.length, 35);
  repo.issue(105).body = "It got worse";
  repo.issue(101).labels = ["bug"];
  const { text, list } = await numbers(call);
  assert.deepEqual(list.filter((n) => n < 106), [102, 105]);
  assert.match(text, /"issue":105,.*?"is":"changed since"/);
});
test("a list that waits is opened again elsewhere, and both pages can sign, but once", async () => {
  let time = Date.now();
  const one = await set({ now: () => time });
  const { p } = await one.propose(three);
  const two = await set({ folder: one.folder, now: () => time });
  assert.match((await two.call("check_changes", {})).content[0].text, new RegExp(`${p.id}.*3 proposed, waits`));
  const r = await two.call("open_changes", { id: p.id });
  const q = r._meta[FOR_VIEW];
  assert.notEqual(q.key, p.key);
  assert.ok(!r.content[0].text.includes(q.key));
  assert.ok(!(await two.sign(q)).isError);
  await two.ended(q);
  no(await one.sign(p), /signed already/);
  assert.equal((await one.call("open_changes", { id: p.id }))._meta[FOR_VIEW].state, "done");
  const old = (await one.propose([{ issue: 106, add: ["question"] }])).p;
  time += 25 * 60 * 60 * 1000;
  no(await one.call("open_changes", { id: old.id }), /too old/);
});
test("what the first version kept can still be signed and read", async () => {
  const one = await set();
  const { p } = await one.propose(three);
  const file = join(one.folder, "proposals", `${p.id}.json`);
  const { keys, looked, fine, ...old } = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, JSON.stringify({ ...old, key: keys[0], rows: old.rows.map(({ about, ...r }) => r) }));
  assert.ok(!(await one.sign(p, p.rows.slice(1))).isError);
  await one.ended(p);
  assert.equal((await one.propose([{ issue: 101, add: ["bug"] }])).p.rows.length, 1);
  assert.equal((await numbers(one.call)).list.length, 39);
});
test("a damaged file does not stop the rest", async () => {
  const { propose, call, folder } = await set();
  writeFileSync(join(folder, "proposals", "deadbeef.json"), '{"id":"dead');
  assert.equal((await propose(three)).p.rows.length, 3);
  assert.equal((await numbers(call)).list.length, 37);
});
test("a label with a comma in it is a label", async () => {
  const { propose, sign, ended, repo } = await set();
  repo.issue(101).labels = ["good, first"];
  const { p } = await propose([{ issue: 101, add: ["bug"] }]);
  assert.ok(!(await sign(p)).isError);
  await ended(p);
  assert.deepEqual(repo.issue(101).labels, ["good, first", "bug"]);
});
test("labels beyond the first page are not taken for new ones", async () => {
  const more = Array.from({ length: 230 }, (_, i) => `area ${i}`);
  const { propose } = await set({ more, rules: RULES });
  const { p } = await propose([{ issue: 101, add: ["area 229"] }]);
  assert.deepEqual([p.rows[0].after, p.kept, p.fresh], [["area 229"], [], []]);
});
