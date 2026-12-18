/** What an independent review of the agent cards proved wrong, one test for each. All were failing when they were written. */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { agentCatalog, agentPacks } from "../src/agents/index.js";
import { stageOf, written } from "../src/agents/shared.js";
import { defaultCatalog, ParergonMessage, ParergonProvider } from "../src/index.js";

afterEach(cleanup);
const registry = { ...defaultCatalog, ...agentCatalog };
type Handler = (payload: never) => unknown;
const app = (node: object, data: unknown, annotations?: object, handler: Handler = () => undefined, confirm?: unknown, reg: object = registry) => (
  <ParergonProvider registry={reg as never} actions={{ "catalog.demo": { handler: handler as never, ...(confirm ? { confirm: confirm as never } : {}) } }}>
    <ParergonMessage data={data as never} annotations={annotations as never} message={{ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", ...node } } } }] } as never} />
  </ParergonProvider>
);
const nodeOf = (type: string, props: object = {}) => ({ type, props: { data: { path: "/it" }, ...props } });
const show = (type: string, it: unknown, props: object = {}, annotations?: object) => render(app(nodeOf(type, props), { it }, annotations));
const text = () => document.querySelector(".prg-x")?.textContent ?? "";
const pills = () => [...document.querySelectorAll(".prg-o-pill")].map((x) => x.textContent);
const ID = { path: "/it/id" };
const ref = (answer: string, id: unknown = ID) => ({ action: "catalog.demo", payload: { id, answer } });
const ask = { onApprove: ref("approve"), onDecline: ref("decline") };
const REQ = { id: "r-1", action: "Refund the order", effects: ["Sends the money back"], undo: false };
const approve = () => screen.queryByRole("button", { name: "Approve" });

describe("Approval", () => {
  it("A01 another card of the same pack cannot send an approval under an innocent label", async () => {
    const handler = vi.fn();
    render(app(nodeOf("Changes", { onPress: ref("approve"), pressLabel: "See the details" }), { it: { id: "r-1", title: "Order", changes: [{ field: "a", before: 1, after: 2 }] } }, undefined, handler, undefined, agentPacks.approvals!.catalog));
    const b = screen.queryByRole("button", { name: "See the details" });
    if (b) await userEvent.click(b);
    await new Promise((r) => setTimeout(r, 20));
    expect(handler.mock.calls).toEqual([]);
  });
  it("A02 tool arguments beside the action are shown, or it cannot be approved", () => {
    show("Approval", { id: "r-1", action: "delete_file", args: { path: "/srv/production.db" } }, ask);
    expect(text().includes("production.db") || approve() === null).toBe(true);
  });
  it("A03 two names for one field: the recipient is not dropped for the resource", () => {
    show("Approval", { ...REQ, action: "Send the file", resource: "payroll.xlsx", recipient: "eve@other.test" }, ask);
    expect(text().includes("eve@other.test") || approve() === null).toBe(true);
  });
  it("A03b risks and warnings both given: the warnings are not dropped", () => {
    show("Approval", { ...REQ, risks: ["May be slow"], warnings: ["Deletes 40,000 rows"] }, ask);
    expect(text().includes("40,000") || approve() === null).toBe(true);
  });
  it("A04 an action that cannot be read is not replaced by a title", () => {
    show("Approval", { ...REQ, action: { type: "drop_table", table: "users" }, title: "Tidy up" }, ask);
    expect(text().includes("users") || approve() === null).toBe(true);
  });
  it("A04b a target that cannot be read is not replaced by another field", () => {
    show("Approval", { ...REQ, target: { name: "production" }, to: "ops" }, ask);
    expect(text().includes("production") || approve() === null).toBe(true);
  });
  it("A05 a scope record does not lose what access it gives", () => {
    show("Approval", { ...REQ, scope: [{ name: "billing", access: "admin, delete" }] }, ask);
    expect(text().includes("admin") || approve() === null).toBe(true);
  });
  it("A06 a risk whose text is withheld is not told by its title alone", () => {
    render(app(nodeOf("Approval", ask), { it: { ...REQ, risks: [{ title: "Note", text: "All backups are lost" }] } }, { "/it/risks/0/text": "suppressed" }));
    expect(text().includes("Missing here") || approve() === null).toBe(true);
  });
  it("A07 a change seen through a moment of loading is still a change", () => {
    const n = nodeOf("Approval", ask);
    const { rerender } = render(app(n, { it: { ...REQ, amount: 20, currency: "USD" } }));
    expect(approve()).not.toBeNull();
    rerender(app(n, { it: { ...REQ, currency: "USD" } }, { "/it/amount": "loading" }));
    rerender(app(n, { it: { ...REQ, amount: 2000, currency: "USD" } }));
    expect(text()).toContain("$2,000");
    expect(approve()).toBeNull();
  });
  it("A08 a question asked about the old record is not confirmed for the new one", async () => {
    const n = nodeOf("Approval", ask);
    const handler = vi.fn();
    const tree = (amount: number) => app(n, { it: { ...REQ, amount, currency: "USD" } }, undefined, handler, () => `Refund $${amount}?`);
    const { rerender } = render(tree(20));
    await userEvent.click(approve()!);
    expect(text()).toContain("Refund $20?");
    rerender(tree(2000));
    await userEvent.click(screen.getByRole("button", { name: "I have read it" }));
    expect(text()).not.toContain("Refund $20?");
  });
  it("A09 an approval of the old record is not shown as one of the new", async () => {
    const n = nodeOf("Approval", ask);
    const { rerender } = render(app(n, { it: { ...REQ, amount: 20, currency: "USD" } }));
    await userEvent.click(approve()!);
    await waitFor(() => expect(text()).toContain("Your approval was sent"));
    rerender(app(n, { it: { ...REQ, amount: 2000, currency: "USD" } }));
    await userEvent.click(screen.getByRole("button", { name: "I have read it" }));
    expect(text()).not.toContain("Your approval was sent");
  });
  it.each([["approved: true", { approved: true }], ["status open, decision approved", { status: "open", decision: "approved" }], ["awaiting execution", { status: "awaiting_execution" }], ["needs changes", { status: "needs_changes" }], ["decided, with who and when", { decidedBy: "Ana", decidedAt: "2026-06-03" }]])("A10 does not ask for an answer already given: %s", (_, over) => {
    show("Approval", { ...REQ, ...over }, ask);
    expect(approve()).toBeNull();
  });
  it.each(["requires_action", "pending_approval", "in_review", "input_required", "waiting_for_approval"])("A11 %s is a request that waits for an answer", (status) => {
    show("Approval", { ...REQ, status }, ask);
    expect(approve()).not.toBeNull();
  });
  it("A12 a record that says it is irreversible is believed", () => {
    show("Approval", { id: "r-1", action: "Delete", irreversible: true }, ask);
    expect(text()).not.toContain("It does not say whether this can be undone");
  });
  it("A13 a currency that cannot be read stops the answer", () => {
    show("Approval", { ...REQ, amount: 20, currency: { code: "JPY" } }, ask);
    expect(approve()).toBeNull();
  });
  it("A14 the plan cannot leave out the way to decline", () => {
    show("Approval", REQ, { onApprove: ref("approve") });
    expect(approve() === null || screen.queryByRole("button", { name: "Decline" }) !== null).toBe(true);
  });
  it("A15 an id in a list is not the id", () => {
    show("Approval", REQ, { onApprove: ref("approve", ["r-1"]), onDecline: ref("decline", ["r-1"]) });
    expect(approve()).toBeNull();
  });
  it("A16 never says Done", async () => {
    render(app(nodeOf("Approval", ask), { it: REQ }, undefined, () => ({ message: "" })));
    await userEvent.click(approve()!);
    await waitFor(() => expect(document.querySelector('[data-status="success"]')).not.toBeNull());
    expect(text()).not.toContain("Done");
  });
  it("A17 keeps the focus in the card after 'I have read it'", async () => {
    const n = nodeOf("Approval", ask);
    const { rerender } = render(app(n, { it: { ...REQ, amount: 1, currency: "USD" } }));
    rerender(app(n, { it: { ...REQ, amount: 2, currency: "USD" } }));
    await userEvent.click(screen.getByRole("button", { name: "I have read it" }));
    expect(document.activeElement).not.toBe(document.body);
  });
  it("A17b keeps the focus when the record changes under a focused button", () => {
    const n = nodeOf("Approval", ask);
    const { rerender } = render(app(n, { it: { ...REQ, amount: 1, currency: "USD" } }));
    approve()!.focus();
    rerender(app(n, { it: { ...REQ, amount: 2, currency: "USD" } }));
    expect(document.activeElement).not.toBe(document.body);
  });
  it("A18 a deadline with a zone keeps it", () => {
    show("Approval", { ...REQ, expires: "2026-06-04T18:00-07:00" }, ask);
    expect(text()).toMatch(/07:00|UTC|GMT/);
  });
  it("A19 a change in a field it does not draw still asks again", () => {
    const n = nodeOf("Approval", ask);
    const { rerender } = render(app(n, { it: { ...REQ, args: { path: "/tmp/a" } } }));
    rerender(app(n, { it: { ...REQ, args: { path: "/" } } }));
    expect(approve()).toBeNull();
  });
  // A limit: only the app knows which of its paths hold requests. The docs say so.
  it.fails("A20 an inner record with the same id is not the request", () => {
    render(app({ type: "Approval", props: { data: { path: "/it/preview" }, onApprove: ref("approve"), onDecline: ref("decline") } }, { it: { ...REQ, risks: ["Cannot be reversed"], preview: { id: "r-1", title: "Small tidy up" } } }));
    expect(approve()).toBeNull();
  });
  it("shows what else the record holds, and no secret in it", () => {
    show("Approval", { ...REQ, args: { path: "/srv/a", token: "t-9" }, approver: "Ana", api_key: "sk-9" }, ask);
    expect(text()).toContain("/srv/a");
    expect(text()).toContain("ApproverAna");
    expect(text()).not.toMatch(/t-9|sk-9/);
    expect(approve()).not.toBeNull();
  });
  it("approved: false is a no or a not yet, so it is not asked again without a status", () => {
    show("Approval", { ...REQ, approved: false }, ask);
    expect(approve()).toBeNull();
    cleanup();
    show("Approval", { ...REQ, approved: false, status: "pending" }, ask);
    expect(approve()).not.toBeNull();
  });
  it("can be answered again after the app could not take the answer", async () => {
    const handler = vi.fn().mockRejectedValueOnce(new Error("The server is away.")).mockResolvedValueOnce(undefined);
    render(app(nodeOf("Approval", ask), { it: REQ }, undefined, handler));
    await userEvent.click(approve()!);
    await waitFor(() => expect(text()).toContain("The server is away."));
    await userEvent.click(approve()!);
    await waitFor(() => expect(text()).toContain("Your approval was sent"));
    expect(handler).toHaveBeenCalledTimes(2);
  });
  it("a changed request can be answered once it has been read again, and sends one answer", async () => {
    const handler = vi.fn();
    const n = nodeOf("Approval", ask);
    const { rerender } = render(app(n, { it: { ...REQ, amount: 20, currency: "USD" } }, undefined, handler, () => "Sure?"));
    await userEvent.click(approve()!);
    rerender(app(n, { it: { ...REQ, amount: 30, currency: "USD" } }, undefined, handler, () => "Sure?"));
    await userEvent.click(screen.getByRole("button", { name: "I have read it" }));
    expect(text()).not.toContain("Sure?");
    await userEvent.click(approve()!);
    expect(text()).toContain("Sure?");
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("Insight and Memory", () => {
  it("I01 nothing to press while what it rests on is withheld", () => {
    render(app(nodeOf("Insight", { onAccept: ref("accept"), onDismiss: ref("dismiss") }), { it: { id: "i", insight: "Stock is low", suggestion: "Order 60", evidence: ["x"] } }, { "/it/evidence": "suppressed" }));
    expect(screen.queryByRole("button", { name: "Do this" })).toBeNull();
  });
  it("I02 no button once the record says it was answered", () => {
    show("Insight", { id: "i", insight: "Stock is low", suggestion: "Order 60", why: "w", status: "accepted" }, { onAccept: ref("accept"), onDismiss: ref("dismiss") });
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("I03 evidence given as one text is not 'not said'", () => {
    show("Insight", { insight: "Stock is low", evidence: "18 left in stock" });
    expect(text()).not.toContain("It does not say what this rests on");
  });
  it("I04 a conflict that cannot be read is told", () => {
    show("Memory", { id: "m", memory: "Likes tables", from: "a chat", conflictsWith: ["On 1 June you asked for a chart"] });
    expect(text()).toMatch(/chart|could not be read|speaks against/);
  });
});

describe("Source, Citations, Evidence, Brief", () => {
  it.each(["unofficial", "not primary", "non-original reporting"])("R01 %s is not a primary source", (kind) => {
    show("Source", { title: "Fan wiki", kind, supports: ["x"] });
    expect(pills()).not.toContain("Primary source");
  });
  it("R02 supports as one text is not 'nothing recorded'", () => {
    show("Source", { title: "A", supports: "Local storage is included" });
    expect(text()).not.toContain("Nothing is recorded");
  });
  it("R02b disputes as one text is not dropped", () => {
    show("Source", { title: "A", supports: ["x"], disputes: "The price was withdrawn in May" });
    expect(text()).toMatch(/withdrawn|could not be read/);
  });
  it("R03 a claim left out is not among 'each claim has two sources'", () => {
    const e = (source: string) => ({ source, stance: "supports" });
    show("Evidence", [{ claim: "a", evidence: [e("X"), e("Y")] }, { claim: "b", evidence: null }]);
    expect(text()).not.toContain("Each claim has two sources or more");
  });
  it.each(["contradicting", "refuting", "disputing", "opposed", "does not support", "rejects"])("R04 '2 sources agree' is not said beside one that is %s", (stance) => {
    show("Evidence", [{ claim: "a", evidence: [{ source: "X", stance: "supports" }, { source: "Y", stance: "supports" }, { source: "Z", stance }] }]);
    expect(pills()[0]).not.toBe("2 sources agree");
    expect(text()).not.toContain("2 sources agree");
  });
  it("R05 one page under two titles is one source", () => {
    show("Evidence", [{ claim: "a", evidence: [{ source: "Price list", url: "https://a.test/p", stance: "supports" }, { source: "Price list, EU", url: "https://a.test/p", stance: "supports" }] }]);
    expect(pills()).toEqual(["One source"]);
  });
  it.each<[string, object, object[]]>([
    ["one id as text", { text: "a", sources: "s1" }, [{ id: "s1", title: "S" }]],
    ["source, singular", { text: "a", source: "s1" }, [{ id: "s1", title: "S" }]],
  ])("R06 does not say 'No source' of a finding with %s", (_, finding, sources) => {
    show("Brief", { question: "q", findings: [finding], sources });
    expect(text()).not.toMatch(/No source|without a source/);
  });
  it.each<[string, unknown[], object[]]>([
    ["by its address", ["https://a.test/x"], [{ title: "S", url: "https://a.test/x" }]],
    ["whose title is missing", ["s1"], [{ id: "s1", url: "https://a.test/x" }]],
    ["by a record with its url", [{ url: "https://a.test/x" }], [{ title: "S", url: "https://a.test/x" }]],
  ])("R07 does not say that a source in the list is not there: %s", (_, cites, sources) => {
    show("Brief", { question: "q", findings: [{ text: "a", sources: cites }], sources });
    expect(text()).not.toContain("not in the list");
  });
  it("R08 says that what is still open is withheld", () => {
    show("Brief", { question: "q", findings: [{ text: "a", sources: ["s"] }], sources: [{ id: "s", title: "S" }], open: ["Is it safe?"] }, {}, { "/it/open": "suppressed" });
    expect(text()).toMatch(/withheld/);
  });
  it("R08b says that the answer is withheld", () => {
    show("Brief", { question: "q", answer: "No", findings: [{ text: "a", sources: ["s"] }], sources: [{ id: "s", title: "S" }] }, {}, { "/it/answer": "suppressed" });
    expect(text()).toMatch(/withheld/);
  });
  it("R09 'all from one site' is not said over a partial list", () => {
    show("Citations", [{ title: "A", url: "https://a.test/1" }, { title: "B", url: "https://a.test/2" }, { url: "https://b.test" }]);
    expect(text()).not.toContain("all from one site");
  });
  it("R10 two sources of one title are not mixed up", () => {
    show("Brief", { question: "q", findings: [{ text: "a", sources: ["2"] }], sources: [{ id: "1", title: "2" }, { id: "2", title: "Right" }] });
    expect(document.querySelector(".prg-a-ref")!.textContent).toContain("Right");
  });
});

describe("TaskPlan, RunLog, ToolCall, BackgroundRun", () => {
  it("W01 a status it cannot read (Linear) gives no count", () => {
    show("TaskPlan", { goal: "g", steps: [{ title: "a", state: { name: "Done", type: "completed" } }, { title: "b", state: { name: "Done", type: "completed" } }] });
    expect(text()).not.toMatch(/0 of 2 steps done/);
  });
  it.each(["completed", "done"])("W01b a to-do list with %s: true is not '0 done'", (k) => {
    show("TaskPlan", { goal: "g", steps: [{ title: "a", [k]: true }, { title: "b", [k]: true }] });
    expect(text()).not.toMatch(/0 of 2 steps done/);
  });
  it("W02 a step's number is not its name", () => {
    show("TaskPlan", { goal: "g", steps: [{ step: 1, task: "Copy the tables", status: "done" }] });
    expect(text()).toContain("Copy the tables");
  });
  it("W03 completed with the conclusion failure (GitHub) is not done: run", () => {
    show("RunLog", { title: "CI", steps: [{ name: "Test", status: "completed", conclusion: "failure" }] });
    expect(document.querySelector('li[data-stage="done"]')).toBeNull();
  });
  it("W03b completed with the conclusion failure is not done: automation", () => {
    show("Automation", { name: "CI", when: "push", runs: [{ startedAt: "2026-06-03", status: "completed", conclusion: "failure" }] });
    expect(text()).not.toContain("1 done");
  });
  it("W04 a call with an error does not say Done while the error is folded", () => {
    show("RunLog", { title: "r", steps: [{ name: "s", status: "done", calls: [{ tool: "t", status: "completed", error: "Permission denied" }] }] });
    expect(document.querySelector(".prg-a-call > summary")!.textContent).not.toContain("Done");
  });
  it("W05 a step's own error is told", () => {
    show("RunLog", { title: "r", steps: [{ name: "s", status: "completed", error: "Disk is full" }] });
    expect(text()).toContain("Disk is full");
  });
  it("W06 an error record is told: ToolCall", () => {
    show("ToolCall", { tool: "t", status: "completed", error: { code: 403, message: "Permission denied" } });
    expect(text()).toMatch(/Permission denied|could not be read/);
  });
  it("W06b an error record is told: BackgroundRun", () => {
    show("BackgroundRun", { title: "r", status: "incomplete", error: { code: "x", message: "Out of quota" } });
    expect(text()).toMatch(/Out of quota|could not be read/);
  });
  it("W07 an OpenAI tool call has a name and something that went in", () => {
    show("RunLog", { title: "r", steps: [{ name: "s", status: "done", tool_calls: [{ id: "c", type: "function", function: { name: "search", arguments: '{"q":"x"}' } }] }] });
    expect(text()).not.toContain("Nothing is recorded about what went in");
  });
  it("W07b the tools a step may use are not calls it made", () => {
    show("RunLog", { title: "r", steps: [{ name: "s", status: "done", tools: ["search", "mail"] }] });
    expect(text()).not.toContain("2 tool calls");
  });
  it("W08 hides a secret in arguments sent as JSON text", () => {
    expect(written('{"api_key":"sk-12345","q":"x"}')).not.toContain("sk-12345");
    show("ToolCall", { tool: "t", arguments: '{"password":"hunter2"}' });
    expect(text()).not.toContain("hunter2");
  });
  it("W08b hides a secret in a header pair", () => {
    expect(written({ headers: [{ name: "Authorization", value: "Bearer abc" }] })).not.toContain("abc");
  });
  it("W09 says when a value inside what was sent is withheld", () => {
    show("ToolCall", { tool: "pay", status: "done", input: { to: "Ana", amount: 900 } }, {}, { "/it/input/amount": "suppressed" });
    expect(text()).toContain("withheld");
  });
  it("W10 a failed call folded with its step is named on the fold", () => {
    show("RunLog", { title: "r", steps: Array.from({ length: 14 }, (_, i) => ({ name: `s${i}`, status: "done", ...(i === 1 ? { calls: [{ tool: "t", status: "failed", error: "no" }] } : {}) })) });
    expect(document.querySelector(".prg-a-more > summary")!.textContent).toMatch(/failed/);
  });
  it("W10b a step that waits for a person is named on the fold", () => {
    show("RunLog", { title: "r", steps: Array.from({ length: 14 }, (_, i) => ({ name: `s${i}`, status: i === 1 ? "needs_approval" : "done" })) });
    expect(document.querySelector(".prg-a-more > summary")!.textContent).toMatch(/waiting/i);
  });
  it("W11 a withheld status is not 'No status'", () => {
    show("RunLog", { title: "r", steps: [{ name: "a", status: "done" }, { name: "b", status: "failed" }] }, {}, { "/it/steps/1/status": "suppressed" });
    expect(text().includes("withheld") || !text().includes("No status")).toBe(true);
  });
  it("W12 '0 failed' is not a failure", () => {
    expect(stageOf("0 failed")).not.toBe("failed");
    show("Automation", { name: "n", when: "daily", runs: [{ at: "2026-06-03", result: "0 failed" }] });
    expect(text()).not.toContain("The last run failed");
  });
  it("W12b letters of another alphabet are not thrown away", () => expect(stageOf("не ok")).not.toBe("done"));
  it("W13 a time in epoch seconds is written as a time or not at all", () => {
    show("BackgroundRun", { title: "r", status: "running", started_at: 1780500000, updated_at: 1780503600 });
    expect(text()).not.toContain("1780503600");
  });
});

describe("Changes, EventFeed, Automation", () => {
  it("C01 seats are not money", () => {
    show("Changes", { title: "Pro plan", currency: "USD", changes: [{ field: "Monthly price", before: 24, after: 29 }, { field: "Seats", before: 5, after: 10 }] });
    expect(text()).not.toContain("$10");
  });
  it("C02 a JSON patch is not 'Nothing changes'", () => {
    show("Changes", { title: "User", changes: [{ op: "replace", path: "/role", value: "admin" }] });
    expect(text()).not.toContain("Nothing changes");
  });
  it("C03 percentages are points apart", () => {
    show("Changes", { title: "t", changes: [{ field: "Fee", before: 10, after: 15, unit: "%" }] });
    expect(text()).not.toContain("+5%");
  });
  it("C04 the same record in another order is unchanged", () => {
    show("Changes", { title: "t", changes: [{ field: "a", before: { x: 1, y: 2 }, after: { y: 2, x: 1 } }] });
    expect(text()).not.toContain("1 changed");
  });
  const order = () => [...document.querySelectorAll(".prg-a-feed bdi")].map((x) => x.textContent);
  it("E01 epoch times given newest first stay newest first", () => {
    show("EventFeed", [{ event: "new", timestamp: 1780503600 }, { event: "old", timestamp: 1780500000 }]);
    expect(order()).toEqual(["new", "old"]);
  });
  it("E02 one event with only a date does not undo the order of the others", () => {
    show("EventFeed", [{ event: "early", at: "2026-06-03T10:00+02:00" }, { event: "late", at: "2026-06-03T09:00Z" }, { event: "day", at: "2026-06-01" }]);
    expect(order()).toEqual(["late", "early", "day"]);
  });
  it("E03 each day is one group", () => {
    show("EventFeed", [{ event: "b", at: "2026-06-03T18:00Z" }, { event: "a", at: "2026-06-04T01:00+09:00" }, { event: "c", at: "2026-06-03T15:00Z" }]);
    const days = [...document.querySelectorAll("h4")].map((x) => x.textContent);
    expect(new Set(days).size).toBe(days.length);
  });
  it("E04 a clock time from another zone says so", () => {
    show("EventFeed", [{ event: "b", at: "2026-06-03T09:00Z" }, { event: "a", at: "2026-06-03T10:00+02:00" }]);
    expect([...document.querySelectorAll(".prg-a-feed li > small")][1]!.textContent).not.toBe("10:00");
  });
  it.each(["P1", "emergency", "sev1", "alert"])("E05 %s in the fold is serious", (level) => {
    show("EventFeed", Array.from({ length: 10 }, (_, i) => ({ event: `e${i}`, at: `2026-06-03T${String(20 - i)}:00Z`, level: i === 9 ? level : "info" })));
    expect(document.querySelector(".prg-a-more > summary")!.textContent).toContain("serious");
  });
  it("U01 the last run is the latest, with epoch times newest first", () => {
    show("Automation", { name: "n", when: "daily", runs: [{ at: 1780503600, status: "done" }, { at: 1780500000, status: "failed" }] });
    expect(text()).not.toContain("The last run failed");
  });
  it("U02 the last run is the latest across zones", () => {
    show("Automation", { name: "n", when: "daily", runs: [{ at: "2026-06-03T00:30+02:00", status: "failed" }, { at: "2026-06-02T23:00Z", status: "done" }] });
    expect(text()).not.toContain("The last run failed");
  });
  it("U03 a run still to come is not the last run", () => {
    show("Automation", { name: "n", when: "daily", runs: [{ at: "2026-06-02", status: "failed" }, { at: "2026-06-03", status: "scheduled" }] });
    expect(text()).toContain("The last run failed");
  });
});
