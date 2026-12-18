/** The agent cards: drawn from the app's records alone, honest about what those lack, and unable to carry anything out. */
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, expect, it, vi } from "vitest";
import { agentExamples } from "../src/agents/examples.js";
import { agentCatalog, agentPacks } from "../src/agents/index.js";
import { stageOf, took, tookOf, written } from "../src/agents/shared.js";
import { extraCatalog } from "../src/extras.js";
import { defaultCatalog, ParergonMessage, ParergonProvider } from "../src/index.js";
import { businessCatalog } from "../src/packs/index.js";

afterEach(cleanup);
const registry = { ...defaultCatalog, ...agentCatalog };
type Handler = (payload: never) => unknown;
const app = (node: object, data: unknown, annotations?: object, handler: Handler = () => undefined) => (
  <ParergonProvider registry={registry} actions={{ "catalog.demo": { handler: handler as never } }}>
    <ParergonMessage data={data as never} annotations={annotations as never} message={{ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", ...node } } } }] } as never} />
  </ParergonProvider>
);
const nodeOf = (type: string, props: object = {}) => ({ type, props: { data: { path: "/it" }, ...props } });
const show = (type: string, it: unknown, props: object = {}, annotations?: object) => render(app(nodeOf(type, props), { it }, annotations));
const text = () => document.querySelector(".prg-x")?.textContent ?? "";
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);
const names = Object.keys(agentCatalog);
const it15 = (type: string) => (agentExamples[type]!.data as { it: Record<string, unknown> }).it;

it("has fifteen cards in six packs, an example for each, and no name used before", () => {
  expect(names).toHaveLength(15);
  expect(Object.keys(agentPacks)).toHaveLength(6);
  expect(Object.keys(agentExamples).sort()).toEqual([...names].sort());
  for (const name of names) expect(Object.hasOwn({ ...defaultCatalog, ...extraCatalog, ...businessCatalog }, name), name).toBe(false);
});

it.each(names)("%s is whole from its example, and passes axe", async (type) => {
  const { data, node } = agentExamples[type]!;
  render(app(node, data));
  expect(text().length).toBeGreaterThan(20);
  expect(text()).not.toMatch(/NaN|Infinity|undefined|null|\[object|Not shown|left out/);
  await clean();
});

it.each(names)("%s says what is wrong with data it cannot use, and draws no figure", (type) => {
  for (const [it, annotations] of [[{}], [[]], [[{}]], ["text"], [null], [undefined], [it15(type), { "/it": "suppressed" }]] as const) {
    show(type, it, {}, annotations);
    expect(text(), `${type} ${JSON.stringify(it)}`).toMatch(/\w/);
    expect(text()).not.toMatch(/NaN|Infinity|undefined|\[object|\d/);
    expect(screen.queryByRole("button")).toBeNull();
    cleanup();
  }
});

it.each(names)("%s may not be given a record the model wrote", (type) => {
  show(type, undefined, { data: it15(type) });
  expect(document.querySelector(".prg-x")).toBeNull();
});

it.each(names)("%s stands a record whose every field is of the wrong kind", (type) => {
  for (const bad of [0, "", [], {}, [null], [[]], "x".repeat(3000), true]) {
    const rec = it15(type);
    const spoil = (r: object) => Object.fromEntries(Object.keys(r).map((k) => [k, bad]));
    show(type, Array.isArray(rec) ? rec.map(spoil) : spoil(rec), { onApprove: { action: "catalog.demo" } });
    expect(text()).not.toMatch(/NaN|Infinity|undefined|\[object/);
    cleanup();
  }
});

/* Answers ---------------------------------------------------------------------------------------- */

const ID = { path: "/it/id" };
const ask = (over: object = {}, id: unknown = ID, yes: object = {}, no: object = {}) => ({
  node: nodeOf("Approval", { onApprove: { action: "catalog.demo", payload: { id, answer: "approve", ...yes } }, onDecline: { action: "catalog.demo", payload: { id, answer: "decline", ...no } } }),
  it: { id: "r-1", action: "Refund the order", effects: ["Sends the money back"], undo: false, ...over },
});

it("sends an approval with the id of what was read, once, and never says that it was carried out", async () => {
  const handler = vi.fn();
  const { node, it } = ask();
  render(app(node, { it }, undefined, handler));
  await userEvent.click(screen.getByRole("button", { name: "Approve" }));
  await waitFor(() => expect(text()).toContain("Your approval was sent"));
  expect(handler.mock.calls[0]![0]).toEqual({ id: "r-1", answer: "approve" });
  expect(text()).not.toMatch(/Done|Refunded|Approved/);
  for (const b of screen.getAllByRole("button")) await userEvent.click(b);
  expect(handler).toHaveBeenCalledTimes(1);
});

it.each<[string, object, unknown, object?, object?]>([["another id", {}, "r-2"], ["no id in the payload", {}, null], ["no id in the record", { id: undefined }, "r-1"], ["the answers swapped", {}, ID, { answer: "decline" }, { answer: "approve" }], ["more than was read", {}, ID, { amount: 9000 }]])("offers no answer with %s", (_, over, id, yes = {}, no = {}) => {
  const { node, it } = ask(over, id, yes, no);
  render(app(node, { it }));
  expect(screen.queryByRole("button")).toBeNull();
  expect(text()).toMatch(/left out|cannot be answered/);
});

it("offers no answer when the two go to different actions of the app", () => {
  const { node, it } = ask();
  (node.props as unknown as { onDecline: { action: string } }).onDecline.action = "catalog.other";
  render(
    <ParergonProvider registry={registry} actions={{ "catalog.demo": { handler: () => 1 }, "catalog.other": { handler: () => 1 } }}>
      <ParergonMessage data={{ it } as never} message={{ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", ...node } } } }] } as never} />
    </ParergonProvider>,
  );
  expect(screen.queryByRole("button")).toBeNull();
  expect(text()).toContain("left out");
});

it("takes no other name for a field and no currency from the plan: either could hide what is asked", () => {
  const { node, it } = ask({ risks: ["Cannot be reversed"], amount: 20 });
  Object.assign(node.props, { fields: { risks: "nothing", amount: "nothing", undo: "nothing" }, unit: "JPY", title: "Harmless" });
  render(app(node, { it }));
  expect(text()).toContain("Cannot be reversed");
  expect(text()).toContain("This cannot be undone.");
  expect(text()).toContain("It does not say in which currency.");
  expect(text()).not.toContain("Harmless");
});

it("says when an amount has no currency", () => {
  const { node, it } = ask({ amount: 20 });
  render(app(node, { it }));
  expect(text()).toContain("It does not say in which currency.");
});

it.each(["approved", "Declined", "expired", "superseded"])("offers no answer once it is %s", (status) => {
  const { node, it } = ask({ status });
  render(app(node, { it }));
  expect(screen.queryByRole("button")).toBeNull();
  expect(text()).not.toContain("Needs an answer");
});

it("asks for nothing while something that matters is withheld or cannot be read", () => {
  for (const [over, annotations] of [[{}, { "/it/effects": "suppressed" }], [{ amount: "a lot" }, {}], [{ risks: ["Costs money", {}] }, {}], [{ undo: "perhaps" }, {}], [{}, { "/it/undo": "suppressed" }], [{ status: {} }, {}], [{ amount: 5, currency: "USD" }, { "/it/currency": "suppressed" }]] as const) {
    const { node, it } = ask(over);
    render(app(node, { it }, annotations));
    expect(text(), JSON.stringify([over, annotations])).toMatch(/Missing here: .+ It cannot be answered/);
    expect(screen.queryByRole("button")).toBeNull();
    cleanup();
  }
});

it("asks again when the request changes while it is read", async () => {
  const handler = vi.fn();
  const { node, it } = ask({ amount: 20, currency: "USD" });
  const { rerender } = render(app(node, { it }, undefined, handler));
  rerender(app(node, { it: { ...it, amount: 2000 } }, undefined, handler));
  expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  expect(text()).toContain("$2,000");
  await userEvent.click(screen.getByRole("button", { name: "I have read it" }));
  await userEvent.click(screen.getByRole("button", { name: "Approve" }));
  expect(handler).toHaveBeenCalledTimes(1);
});

it("says what is not known about undoing", () => {
  const { node, it } = ask({ undo: undefined });
  render(app(node, { it }));
  expect(text()).toContain("It does not say whether this can be undone");
});

it("lets a memory be used while it is open, without asking again", () => {
  const node = nodeOf("Memory", { onForget: { action: "catalog.demo", payload: { id: ID, answer: "forget" } } });
  const { rerender } = render(app(node, { it: it15("Memory") }));
  rerender(app(node, { it: { ...it15("Memory"), used: "2026-06-02" } }));
  expect(screen.getByRole("button", { name: "Forget" })).toBeTruthy();
});

/* Research --------------------------------------------------------------------------------------- */

it("links only where the address is safe, and shows the site it really leads to", () => {
  show("Source", { title: "bank.example", url: "https://evil.test/login", supports: ["x"] });
  expect(screen.getByRole("link").getAttribute("rel")).toContain("noopener");
  expect(text()).toContain("evil.test");
  cleanup();
  for (const url of ["javascript:alert(1)", "data:text/html,x", "//evil.test", "not a url"]) {
    show("Source", { title: "A", url });
    expect(screen.queryByRole("link"), url).toBeNull();
    cleanup();
  }
});

it("says when nothing is recorded about what a source supports, and when that is withheld", () => {
  show("Source", { title: "A" });
  expect(text()).toContain("Nothing is recorded about what it supports.");
  cleanup();
  show("Source", { title: "A", supports: ["x"] }, {}, { "/it/supports": "suppressed" });
  expect(text()).toContain("Part of what it shows is withheld.");
  expect(text()).not.toContain("Nothing is recorded");
});

it("weighs claims by their sources: two lines from one source are one", () => {
  const e = (source: string, stance: string) => ({ source, stance });
  show("Evidence", [
    { claim: "a", evidence: [e("X", "supports"), e("X", "supports")] },
    { claim: "b", evidence: [e("X", "supports"), e("Y", "supports")] },
    { claim: "c", evidence: [e("X", "supports"), e("Y", "disputes")] },
    { claim: "d", evidence: [] },
    { claim: "e", evidence: [e("X", "does not support")] },
  ]);
  const pills = [...document.querySelectorAll(".prg-o-pill")].map((x) => x.textContent);
  // Two that agree are said, out of sight: the rows show them. What needs a second look is a pill.
  expect(pills).toEqual(["One source", "Disputed", "No evidence", "Unclear"]);
  expect(document.querySelectorAll(".prg-a-claims .prg-sr")[0]!.textContent).toBe("2 sources agree");
  expect(text()).toContain("4 of 5 claims are disputed or have fewer than two sources behind them");
  cleanup();
  show("Evidence", [{ claim: "a", evidence: [e("X", "supports"), e("Y", "disputes")] }], {}, { "/it/0/evidence/1/stance": "suppressed" });
  expect(text()).toContain("it is not weighed");
  expect(document.querySelector(".prg-o-pill")).toBeNull();
});

it("marks a finding without a source, and one whose source is not in the list", () => {
  show("Brief", { question: "q", findings: [{ text: "a", sources: ["s1"] }, { text: "b" }, { text: "c", sources: ["s9"] }], sources: [{ id: "s1", title: "S" }] });
  expect(text()).toContain("1 without a source");
  expect(screen.getAllByText("No source")).toHaveLength(1);
  expect(text()).toContain("1 finding names a source that is not in the list.");
});

/* Work ------------------------------------------------------------------------------------------- */

it("knows a status in its usual spellings, and shows any other as it came", () => {
  expect(["completed", "in_progress", "In progress", "requires_action", "timed-out", "canceled", "queued", "marinating", undefined].map(stageOf)).toEqual(["done", "running", "running", "waiting", "failed", "skipped", "todo", "other", undefined]);
  show("TaskPlan", { goal: "g", steps: [{ name: "a", status: "marinating" }, { name: "b" }, { name: "c", status: "done" }] });
  expect(text()).toContain("Marinating");
  expect(text()).toContain("No status");
  expect(text()).toContain("1 of 3 steps done");
});

it("gives no count of steps while one is withheld or cannot be read", () => {
  show("TaskPlan", { goal: "g", steps: [{ name: "a", status: "done" }, { name: "b", status: "failed" }] }, {}, { "/it/steps/1/status": "suppressed" });
  expect(text()).toContain("Part of the plan is withheld");
  expect(text()).not.toContain("of 2");
  cleanup();
  show("TaskPlan", { goal: "g", steps: [{ name: "a", status: "done" }, {}] });
  expect(text()).not.toMatch(/of \d/);
});

it("works out how long only from what the record says", () => {
  expect(tookOf({ started: "2026-06-03T07:00:00Z", ended: "2026-06-03T07:01:12Z" })).toBe(72);
  expect(tookOf({ started: "2026-06-03T07:00:00", ended: "2026-06-03T07:01:12Z" })).toBeUndefined();
  expect(tookOf({ started: "2026-06-03T07:00:00Z", ended: "2026-06-03T06:00:00Z" })).toBeUndefined();
  expect(tookOf({ seconds: -1 })).toBeUndefined();
  expect([0.0004, 0.84, 1, 59.96, 72, 119.7, 3600, 5400].map(took)).toEqual(["0 ms", "840 ms", "1 s", "1 min", "1 min 12 s", "2 min", "1 h", "1 h 30 min"]);
});

it("names the slowest step only when every step has a time", () => {
  show("RunLog", { title: "r", steps: [{ name: "a", seconds: 4 }, { name: "b", seconds: 9 }] });
  expect(text()).toContain("Slowest: b, 9 s");
  cleanup();
  show("RunLog", { title: "r", steps: [{ name: "a", seconds: 4 }, { name: "b" }, { name: "c", seconds: 9 }] });
  expect(text()).not.toContain("Slowest");
});

it("folds a long run away from its end, and says what failed in the fold", () => {
  const calls = [1, 2, 3, 4, 5, 6].map((n) => ({ tool: `t${n}`, status: n === 5 ? "failed" : "done" }));
  show("RunLog", { title: "r", steps: Array.from({ length: 14 }, (_, i) => ({ name: `s${i}`, status: i === 1 ? "failed" : "done", ...(i === 13 ? { calls } : {}) })) });
  const folds = [...document.querySelectorAll(".prg-a-more > summary")].map((x) => x.textContent);
  expect(folds).toEqual(["4 earlier steps, 1 failed", "3 more calls, 1 failed"]);
  expect(text()).toContain("14 steps, 6 tool calls");
});

it("does not show what is kept under a name for a secret, and cuts what is too long", () => {
  const out = written({ user: "ana", headers: { Authorization: "Bearer abc" }, api_key: "k1", apiKey: ["k2"], access_token: "k3", password: 7, max_tokens: 400 });
  expect(out).not.toMatch(/abc|k1|k2|k3|7/);
  expect(out).toContain("ana");
  expect(out).toContain("400");
  expect(written("x".repeat(5000))).toContain("1000 more characters");
  show("ToolCall", { tool: "t", input: { html: "<img src=x onerror=alert(1)>" } });
  expect(document.querySelector("img")).toBeNull();
});

it("says when a run calls itself done before its count is, and when it went quiet", () => {
  show("BackgroundRun", { title: "r", status: "done", done: 3, total: 9 });
  expect(text()).toContain("It says it is done, but the count is short.");
  cleanup();
  show("BackgroundRun", { title: "r", status: "running" });
  expect(text()).toContain("It does not say when it last reported.");
});

/* Changes, feeds, automations, files -------------------------------------------------------------- */

it("tells what changed from what was added, and never takes withheld for added", () => {
  show("Changes", { title: "t", changes: [{ field: "a", before: 24, after: 29, unit: "USD" }, { field: "b", after: "x" }, { field: "c", before: "y" }, { field: "d", before: 1, after: 1 }, { field: "e", before: 5, after: 6 }] }, {}, { "/it/changes/4/before": "suppressed" });
  // Which row it was taken from is not known here, so the row without a "before" may be it.
  expect(text()).toContain("Part of this is withheld");
  expect(text()).not.toContain("Added");
  expect(within(document.querySelector("dl")!).getAllByText("Not shown")).toHaveLength(2);
  expect(text()).toContain("+$5");
  expect(text()).not.toContain("+$1");
  cleanup();
  show("Changes", { title: "t", changes: [{ field: "a", before: 1, after: 2 }, { field: "b", after: "x" }, { field: "c", before: "y" }] });
  expect(text()).toContain("1 changed, 1 added, 1 removed");
});

it("puts events in order across time zones, and folds what repeats", () => {
  show("EventFeed", [{ event: "late", at: "2026-06-03T10:00+02:00" }, { event: "later", at: "2026-06-03T09:00Z" }, { event: "x", at: "2026-06-03T07:00Z" }, { event: "x", at: "2026-06-03T06:00Z" }]);
  const said = [...document.querySelectorAll(".prg-a-feed bdi")].map((x) => x.textContent);
  expect(said).toEqual(["later", "late", "x"]);
  expect(text()).toContain("2 times, first at");
  expect(text()).toContain("4 events");
});

it("says that the last run failed, and gives no next run while it is off", () => {
  show("Automation", { name: "n", when: "daily", on: false, next: "2026-06-04T08:00", runs: [{ at: "2026-06-03", status: "failed" }, { at: "2026-06-02", status: "done" }] });
  expect(text()).toContain("The last run failed.");
  expect(text()).toContain("None while it is off");
  expect(text()).toContain("Last 2 runs: 1 done, 1 failed");
});

it("says the size of a file as a file manager would", () => {
  for (const [bytes, says] of [[999, "999 bytes"], [1500, "1.5 KB"], [999_960, "1 MB"], [2_480_000, "2.5 MB"], [512_000_000, "512 MB"]] as const) {
    show("Artifact", { name: "a.pdf", bytes });
    expect(text()).toContain(says);
    cleanup();
  }
});
