import { readFileSync } from "node:fs";
import { EventType, PROTOCOL_VERSION } from "@ag-ui/core";
import { EventSchema } from "@ag-ui/core/schemas";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createAGUISession, DEFAULT_LIMITS, fromAGUI, normalizeMessage, resolvePointer, type AGUIOptions } from "../src/index.js";

type Json = Record<string, unknown>;
const started = { type: "RUN_STARTED", threadId: "t", runId: "r" };
const finished = { type: "RUN_FINISHED", threadId: "t", runId: "r" };
const open = (messageId: string, more: Json = {}) => ({ type: "TEXT_MESSAGE_START", messageId, ...more });
const say = (messageId: string, delta: string, more: Json = {}) => ({ type: "TEXT_MESSAGE_CONTENT", messageId, delta, ...more });
const close = (messageId: string) => ({ type: "TEXT_MESSAGE_END", messageId });
const text = (messageId: string, words: string) => [open(messageId), say(messageId, words), close(messageId)];
const callStart = (toolCallId: string, toolCallName: string, more: Json = {}) => ({ type: "TOOL_CALL_START", toolCallId, toolCallName, ...more });
const callArgs = (toolCallId: string, delta: string) => ({ type: "TOOL_CALL_ARGS", toolCallId, delta });
const callEnd = (toolCallId: string) => ({ type: "TOOL_CALL_END", toolCallId });
const call = (id: string, name: string) => [callStart(id, name), callArgs(id, "{}"), callEnd(id)];
const result = (toolCallId: string, content: unknown) => ({ type: "TOOL_CALL_RESULT", messageId: `result-${toolCallId}`, toolCallId, content: typeof content === "string" ? content : JSON.stringify(content) });
const says = (delta: string, more: Json = {}) => ({ type: "TEXT_MESSAGE_CHUNK", delta, ...more });
const calls = (more: Json) => ({ type: "TOOL_CALL_CHUNK", ...more });
const messages = (...list: Json[]) => ({ type: "MESSAGES_SNAPSHOT", messages: list });
const stateIs = (snapshot: unknown) => ({ type: "STATE_SNAPSHOT", snapshot });
const delta = (...ops: unknown[]) => ({ type: "STATE_DELTA", delta: ops });

/** What the renderer does first: nothing the adapter makes may be refused there. */
function accepted(events: readonly unknown[], options?: AGUIOptions) {
  const made = fromAGUI(events, options);
  expect(normalizeMessage(made.message, { limits: DEFAULT_LIMITS })).toMatchObject({ ok: true, diagnostics: [] });
  return { ...made, data: made.message.data as Json | undefined, parts: made.message.parts, codes: made.diagnostics.map((d) => d.code) };
}

/** For events that AG-UI itself accepts. They are put inside a run. */
function run(events: readonly unknown[], options?: AGUIOptions) {
  const all = [started, ...events, finished];
  for (const event of all) expect(EventSchema.safeParse(event).error).toBe(undefined);
  return accepted(all, options);
}

/** For events that AG-UI does not accept, or that come in an order it forbids. */
const broken = (events: readonly unknown[], options?: AGUIOptions) => accepted([started, ...events, finished], options);

/** Every event type of the pinned version: whether it has an effect here, an example, and what must come before it. */
const EVENTS: { readonly [type in `${EventType}`]: readonly ["supported" | "ignored", Json, ...unknown[]] } = {
  TEXT_MESSAGE_START: ["supported", open("m"), started],
  TEXT_MESSAGE_CONTENT: ["supported", say("m", "Hi"), started, open("m")],
  TEXT_MESSAGE_END: ["supported", close("m"), started, open("m")],
  TEXT_MESSAGE_CHUNK: ["supported", says("Hi", { messageId: "m" }), started],
  TOOL_CALL_START: ["supported", callStart("c", "search"), started],
  TOOL_CALL_ARGS: ["supported", callArgs("c", "{}"), started, callStart("c", "search")],
  TOOL_CALL_END: ["supported", callEnd("c"), started, callStart("c", "search")],
  TOOL_CALL_CHUNK: ["supported", calls({ toolCallId: "c", toolCallName: "search" }), started],
  TOOL_CALL_RESULT: ["supported", result("c", 1), started, ...call("c", "search")],
  STATE_SNAPSHOT: ["supported", stateIs({}), started],
  STATE_DELTA: ["supported", delta({ op: "add", path: "/a", value: 1 }), started],
  MESSAGES_SNAPSHOT: ["supported", messages({ id: "m", role: "assistant", content: "Hi" }), started],
  RUN_STARTED: ["supported", started],
  RUN_FINISHED: ["supported", finished, started],
  RUN_ERROR: ["supported", { type: "RUN_ERROR", message: "Down" }, started],
  ACTIVITY_SNAPSHOT: ["ignored", { type: "ACTIVITY_SNAPSHOT", messageId: "a", activityType: "PLAN", content: {} }, started],
  ACTIVITY_DELTA: ["ignored", { type: "ACTIVITY_DELTA", messageId: "a", activityType: "PLAN", patch: [] }, started],
  RAW: ["ignored", { type: "RAW", event: {} }, started],
  CUSTOM: ["ignored", { type: "CUSTOM", name: "x", value: 1 }, started],
  STEP_STARTED: ["ignored", { type: "STEP_STARTED", stepName: "s" }, started],
  STEP_FINISHED: ["ignored", { type: "STEP_FINISHED", stepName: "s" }, started],
  REASONING_START: ["ignored", { type: "REASONING_START", messageId: "r" }, started],
  REASONING_MESSAGE_START: ["ignored", { type: "REASONING_MESSAGE_START", messageId: "r", role: "reasoning" }, started],
  REASONING_MESSAGE_CONTENT: ["ignored", { type: "REASONING_MESSAGE_CONTENT", messageId: "r", delta: "hm" }, started],
  REASONING_MESSAGE_END: ["ignored", { type: "REASONING_MESSAGE_END", messageId: "r" }, started],
  REASONING_MESSAGE_CHUNK: ["ignored", { type: "REASONING_MESSAGE_CHUNK", messageId: "r", delta: "hm" }, started],
  REASONING_END: ["ignored", { type: "REASONING_END", messageId: "r" }, started],
  REASONING_ENCRYPTED_VALUE: ["ignored", { type: "REASONING_ENCRYPTED_VALUE", subtype: "message", entityId: "m", encryptedValue: "x" }, started],
  SUBAGENT_STARTED: ["ignored", { type: "SUBAGENT_STARTED", subagentRunId: "s", name: "helper", subagentName: "helper" }, started],
  SUBAGENT_FINISHED: ["ignored", { type: "SUBAGENT_FINISHED", subagentRunId: "s" }, started],
  SUBAGENT_ERROR: ["ignored", { type: "SUBAGENT_ERROR", subagentRunId: "s", message: "Down" }, started],
};

describe("AG-UI: the pinned version", () => {
  it("is exact, is protocol 1.0, and is not a runtime dependency", () => {
    const { devDependencies, dependencies } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { devDependencies: Json; dependencies?: Json };
    expect(devDependencies["@ag-ui/core"]).toMatch(/^\d+\.\d+\.\d+$/);
    expect(dependencies).toBe(undefined);
    expect(PROTOCOL_VERSION).toBe("1.0");
  });

  it("has no event type that is not decided on here", () => {
    expect(Object.keys(EVENTS).sort()).toEqual(Object.values(EventType).sort());
  });

  it.each(Object.entries(EVENTS))("%s", (type, [effect, event, ...before]) => {
    expect(event["type"]).toBe(type);
    expect(EventSchema.safeParse(event).error).toBe(undefined);
    const session = createAGUISession({ trustState: true, trustedTools: ["search"] });
    session.push(before);
    const earlier = session.snapshot();
    expect(earlier.diagnostics).toEqual([]);
    session.push(event);
    if (effect === "supported") return expect(session.snapshot().diagnostics).toEqual([]);
    session.push(event);
    const { message, diagnostics } = session.snapshot();
    expect(diagnostics).toEqual([{ code: "agui.unsupported", severity: "info", message: `The event "${type}" is not supported` }]); // once, though it came twice
    expect(message).toEqual(earlier.message);
  });

  it("reports a type from a later version in the same way", () => {
    expect(broken([{ type: "VIDEO_STARTED" }, { type: "VIDEO_STARTED" }]).diagnostics).toEqual([{ code: "agui.unsupported", severity: "info", message: 'The event "VIDEO_STARTED" is not supported' }]);
  });
});

describe("AG-UI: text and tools", () => {
  it("turns a run into an answer, in the order things began", () => {
    const { message, codes } = run(
      [open("m1", { role: "assistant" }), say("m1", "Let me "), callStart("c1", "getMetrics", { parentMessageId: "m1" }), say("m1", "look."), close("m1"), callArgs("c1", '{"q":'), callArgs("c1", "1}"), callEnd("c1"), result("c1", { revenue: 0, rows: [{ a: 1 }] }), ...text("m2", "Revenue was nil.")],
      { trustedTools: ["getMetrics"], messageId: "answer" },
    );
    expect(message).toEqual({
      id: "answer",
      status: "complete",
      parts: [
        { type: "text", id: "m1", text: "Let me look." },
        { type: "tool", id: "c1", toolName: "getMetrics", state: "complete", dataPath: "/tools/c1" },
        { type: "text", id: "m2", text: "Revenue was nil." },
      ],
      data: { tools: { c1: { revenue: 0, rows: [{ a: 1 }] } } },
    });
    expect(codes).toEqual([]);
  });

  it("follows a live run", () => {
    const session = createAGUISession({ trustedTools: ["t"] });
    const now = () => session.snapshot().message;
    expect(now()).toEqual({ id: "ag-ui", status: "streaming", parts: [] });
    session.push(started);
    session.push(open("m"));
    expect(now().parts).toEqual([]); // nothing to show yet
    session.push(say("m", "Hel"));
    const first = now();
    session.push(callStart("c", "t"));
    expect(now().parts[0]).toBe(first.parts[0]);
    expect(now().parts[1]).toEqual({ type: "tool", id: "c", toolName: "t", state: "pending" });
    session.push([say("m", "lo"), close("m"), callEnd("c"), result("c", [1])]);
    expect(now()).toMatchObject({ status: "streaming", parts: [{ text: "Hello" }, { state: "complete" }], data: { tools: { c: [1] } } });
    expect(now().data).toBe(now().data);
    session.push(finished);
    expect(now().status).toBe("complete");
    session.push({ ...started, runId: "r2" }); // a second run continues the answer
    expect(now()).toMatchObject({ status: "streaming", parts: [{ text: "Hello" }, {}] });
  });

  it.each([
    ["JSON", '{"a":1}', { a: 1 }],
    ["words", "3 results found.", "3 results found."],
    ["null", "null", null],
    ["JSON that was cut off", '{"a":1', '{"a":1'],
    ["nothing", "", ""],
  ])("reads a trusted result that is %s", (_, content, value) => {
    expect(run([...call("c", "t"), result("c", content)], { trustedTools: ["t"] }).data).toEqual({ tools: { c: value } });
  });

  it("reads the text of a result in parts, and says that the rest was left out", () => {
    const parts = [{ type: "text", text: '{"a":' }, { type: "image", source: { type: "url", value: "https://example.com/a.png", mimeType: "image/png" } }, { type: "text", text: "1}" }];
    const { data, codes } = run([...call("c", "t"), { ...result("c", ""), content: parts }], { trustedTools: ["t"] });
    expect(data).toEqual({ tools: { c: { a: 1 } } });
    expect(codes).toEqual(["agui.unsupported"]);
  });

  it("shows no words but the assistant's", () => {
    const { parts, diagnostics } = run([open("u", { role: "user" }), say("u", "HIDDEN"), close("u"), says("HIDDEN", { messageId: "s", role: "system" }), ...text("m", "Hi")]);
    expect(parts).toEqual([{ type: "text", id: "m", text: "Hi" }]);
    expect(diagnostics.map((d) => d.message)).toEqual(['Messages with the role "user" are not shown', 'Messages with the role "system" are not shown']);
  });

  it("lets a closed message go on, and a call asked again wait for a new result", () => {
    expect(run([...text("m", "One "), ...text("m", "two")]).parts).toEqual([{ type: "text", id: "m", text: "One two" }]);
    const again = [...call("c", "t"), result("c", 1), ...call("c", "t")];
    expect(run(again, { trustedTools: ["t"] })).toMatchObject({ parts: [{ state: "pending" }], data: undefined, codes: [] });
    expect(run([...again, result("c", 2)], { trustedTools: ["t"] }).data).toEqual({ tools: { c: 2 } });
  });

  it("places data under dataRoot, and refuses a bad one as fromUIMessage does", () => {
    const { data, parts } = run([...call("a/b~c", "t"), result("a/b~c", 1), stateIs(2)], { trustedTools: ["t"], trustState: true, dataRoot: "/ai/v1" });
    expect(data).toEqual({ ai: { v1: { tools: { "a/b~c": 1 }, state: 2 } } });
    expect(parts[0]).toMatchObject({ id: "a_b_c", dataPath: "/ai/v1/tools/a~1b~0c" });
    expect(() => createAGUISession({ dataRoot: "nope" })).toThrow(TypeError);
    expect(() => createAGUISession({ dataRoot: "/__proto__" })).toThrow(TypeError);
  });
});

describe("AG-UI: chunks", () => {
  it("builds a message and a call from chunks, and closes each when the next begins", () => {
    const { parts, codes } = run([says("Let me ", { messageId: "m" }), says("look."), calls({ toolCallId: "c", toolCallName: "t", delta: "{" }), calls({ delta: "}" }), result("c", 1), says("Done.", { messageId: "m2" })], { trustedTools: ["t"] });
    expect(parts).toEqual([
      { type: "text", id: "m", text: "Let me look." },
      { type: "tool", id: "c", toolName: "t", state: "complete", dataPath: "/tools/c" },
      { type: "text", id: "m2", text: "Done." },
    ]);
    expect(codes).toEqual([]);
  });

  it.each([
    ["a step", { type: "STEP_STARTED", stepName: "s" }, false],
    ["a custom event", EVENTS.CUSTOM[1], false],
    ["reasoning", EVENTS.REASONING_START[1], false],
    ["a raw event", EVENTS.RAW[1], true],
    ["an activity", EVENTS.ACTIVITY_SNAPSHOT[1], true],
    ["a step of a subagent", { type: "STEP_STARTED", stepName: "s", subagentRunId: "x" }, true],
  ])("after %s, whether a chunk without an id continues", (_, event, continues) => {
    const { parts, codes } = run([says("A", { messageId: "m" }), event, says("B")]);
    expect(parts).toEqual([{ type: "text", id: "m", text: continues ? "AB" : "A" }]);
    expect(codes.includes("agui.invalid")).toBe(!continues);
  });

  it("keeps the words of parallel subagents apart", () => {
    const one = { subagentRunId: "one" };
    const two = { subagentRunId: "two" };
    const { parts, codes } = run([says("a", { messageId: "1", ...one }), says("x", { messageId: "2", ...two }), says("b", one), says("y", two), says("c", { messageId: "1" })]);
    expect(parts).toMatchObject([{ text: "abc" }, { text: "xy" }]);
    expect(codes).toEqual([]);
    // Without a tag or an id there is no telling whose it is, unless the agent itself is speaking.
    const unclear = run([says("a", { messageId: "1", ...one }), says("x", { messageId: "2", ...two }), says("?"), says("m", { messageId: "3" }), says("n")]);
    expect(unclear.parts).toMatchObject([{ text: "a" }, { text: "x" }, { text: "mn" }]);
    expect(unclear.codes).toEqual(["agui.invalid"]);
  });

  it.each([
    ["no id", says("A")],
    ["a call without a name", calls({ toolCallId: "c" })],
    ["an id that is not text", says("A", { messageId: 1 })],
    ["a role that does not exist", says("A", { messageId: "m", role: "boss" })],
    ["a delta that is not text", { type: "TEXT_MESSAGE_CHUNK", messageId: "m", delta: 1 }],
  ])("refuses a first chunk with %s", (_, event) => expect(broken([event])).toMatchObject({ parts: [], codes: ["agui.invalid"] }));
});

describe("AG-UI: how a run ends", () => {
  it.each([
    ["finished", [started, finished], "complete", undefined],
    ["failed", [started, { type: "RUN_ERROR", message: "Too busy" }], "error", "Too busy"],
    ["failed before it began", [{ type: "RUN_ERROR", message: "No agent" }], "error", "No agent"],
    ["failed after it finished", [started, finished, { type: "RUN_ERROR", message: "Lost" }], "error", "Lost"],
    ["was cut off", [started], "error", undefined],
    ["never began", [], "error", undefined],
    ["was tried again", [started, { type: "RUN_ERROR", message: "Too busy" }, started, finished], "complete", undefined],
  ])("%s", (_, events, status, error) => {
    const { message, codes } = accepted(events);
    expect([message.status, message.error, codes]).toEqual([status, error, []]);
  });

  it("keeps what came before a failure", () => {
    expect(accepted([started, open("m"), say("m", "Half"), { type: "RUN_ERROR", message: "Lost" }]).message).toMatchObject({ status: "error", error: "Lost", parts: [{ text: "Half" }] });
  });

  it.each([
    ["cancelled", { type: "cancelled" }],
    ["waiting for a person", { type: "interrupt", interrupts: [{ id: "i", reason: "confirm" }] }],
  ])("warns about a run that ended %s", (_, outcome) => {
    const last = { ...finished, outcome };
    expect(EventSchema.safeParse(last).error).toBe(undefined);
    expect(accepted([started, last]).diagnostics).toMatchObject([{ code: "agui.unsupported", severity: "warning" }]);
  });

  it.each([
    ["before the run", [...text("m", "x"), started, finished]],
    ["after it finished", [started, finished, ...text("m", "x")]],
    ["after it failed", [started, { type: "RUN_ERROR", message: "" }, ...text("m", "x")]],
  ])("takes nothing from %s", (_, events) => expect(accepted(events)).toMatchObject({ parts: [], codes: ["agui.invalid"] }));

  it("takes nothing after end()", () => {
    const session = createAGUISession();
    session.push([started, ...text("m", "x"), finished]);
    session.end();
    session.push([started, ...text("n", "y")]);
    expect(session.snapshot()).toMatchObject({ message: { status: "complete", parts: [{ text: "x" }] }, diagnostics: [{ code: "agui.invalid" }] });
  });
});

describe("AG-UI: messages snapshot", () => {
  const user = (id: string) => ({ id, role: "user", content: "QUESTION" });
  const assistant = (id: string, content?: string, ...toolCalls: [string, string][]) => ({
    id,
    role: "assistant",
    ...(content === undefined ? {} : { content }),
    ...(toolCalls.length === 0 ? {} : { toolCalls: toolCalls.map(([callId, name]) => ({ id: callId, type: "function", function: { name, arguments: "{}" } })) }),
  });
  const tool = (toolCallId: string, content: string, more: Json = {}) => ({ id: `r-${toolCallId}`, role: "tool", toolCallId, content, ...more });

  it("takes only what follows the last question", () => {
    const { parts, data, codes } = run([messages(user("u1"), assistant("a1", "OLD", ["call_0", "other"]), tool("call_0", "1"), user("u2"), assistant("a2", "Let me look.", ["call_0", "t"]), tool("call_0", "2"), assistant("a3", "Two."))], { trustedTools: ["t"] });
    expect(parts).toMatchObject([{ text: "Let me look." }, { toolName: "t", dataPath: "/tools/call_0" }, { text: "Two." }]);
    expect(data).toEqual({ tools: { call_0: 2 } });
    expect(codes).toEqual([]);
  });

  it("replaces what was streamed, also when the agent gives everything a new id", () => {
    const streamed = [...text("m1", "Let me look."), ...call("c", "t"), result("c", 1), ...text("m2", "Won.")];
    const { parts, data } = run([...streamed, messages(user("u"), assistant("new-1", "Let me look.", ["c", "t"]), tool("c", "1"), assistant("new-2", "One."))], { trustedTools: ["t"] });
    expect(parts).toMatchObject([{ id: "new-1" }, { id: "c" }, { id: "new-2", text: "One." }]);
    expect(data).toEqual({ tools: { c: 1 } });
  });

  it("keeps the identity of parts it only repeats, and lets an open message go on", () => {
    const session = createAGUISession({ trustedTools: ["t"] });
    session.push([started, ...call("c", "t"), result("c", 1), open("m"), say("m", "Hel")]);
    const [before] = session.snapshot().message.parts;
    session.push([messages(user("u"), assistant("a", undefined, ["c", "t"]), tool("c", "1"), assistant("m", "Hel")), say("m", "lo")]);
    const { message, diagnostics } = session.snapshot();
    expect(message.parts[0]).toBe(before);
    expect(message.parts[1]).toMatchObject({ text: "Hello" });
    expect(diagnostics).toEqual([]);
  });

  it("shows a tool's error, and does not use its content", () => {
    const { parts, data } = run([messages(assistant("a", undefined, ["c", "t"]), tool("c", "5", { error: "No access" }))], { trustedTools: ["t"] });
    expect(parts).toEqual([{ type: "tool", id: "c", toolName: "t", state: "error", errorText: "No access" }]);
    expect(data).toBe(undefined);
  });

  it("leaves out roles it does not show", () => {
    const { parts, codes } = run([messages({ id: "r", role: "reasoning", content: "SECRET" }, { id: "p", role: "activity", activityType: "PLAN", content: {} }, { id: "s", role: "system", content: "SECRET" }, assistant("a", "Hi"))]);
    expect(parts).toMatchObject([{ text: "Hi" }]);
    expect(codes).toEqual(["agui.unsupported", "agui.unsupported", "agui.unsupported"]);
  });

  it.each<[string, unknown]>([
    ["no list", "x"],
    ["something that is not a message", [assistant("a", "NEW"), null]],
    ["content that is not text", [{ id: "a", role: "assistant", content: 1 }]],
    ["a call without a name", [{ id: "a", role: "assistant", toolCalls: [{ id: "c", type: "function", function: {} }] }]],
    ["a result without a call id", [{ id: "a", role: "tool", content: "1" }]],
    ["too many messages", Array.from({ length: DEFAULT_LIMITS.maxArrayLength + 1 }, () => assistant("a", "NEW"))],
  ])("is refused whole when it has %s", (_, list) => {
    const { parts, codes } = broken([...text("m", "Kept"), { type: "MESSAGES_SNAPSHOT", messages: list }]);
    expect(parts).toMatchObject([{ text: "Kept" }]);
    expect(codes).toEqual(["agui.invalid"]);
  });

  it("does not add a message to itself when it is listed twice", () => {
    expect(broken([messages(assistant("a", "Hi"), assistant("a", "Hi"))])).toMatchObject({ parts: [{ text: "Hi" }], codes: ["agui.invalid"] });
  });
});

describe("AG-UI: state", () => {
  const trust = { trustState: true };

  it("is left out unless the host trusts it", () => {
    const { data, message, diagnostics } = run([stateIs({ revenue: "UNTRUSTED" }), delta({ op: "add", path: "/x", value: "UNTRUSTED" })]);
    expect(data).toBe(undefined);
    expect(JSON.stringify([message, diagnostics])).not.toContain("UNTRUSTED");
    expect(diagnostics).toMatchObject([{ code: "agui.untrusted" }]);
    expect(fromAGUI([started, stateIs(1)], { trustState: "yes" } as unknown as AGUIOptions).message.data).toBe(undefined);
  });

  it("applies all six operations of RFC 6902", () => {
    const ops = [
      { op: "test", path: "/a", value: 1 },
      { op: "add", path: "/list/-", value: 3 },
      { op: "replace", path: "/a", value: 2 },
      { op: "copy", from: "/list", path: "/copy" },
      { op: "move", from: "/list/0", path: "/list/2" },
      { op: "move", from: "/nil", path: "/none" },
      { op: "remove", path: "/gone" },
    ];
    const { data, codes } = run([stateIs({ a: 1, list: [1, 2], gone: true, nil: null }), delta(...ops)], trust);
    expect(data).toEqual({ state: { a: 2, list: [2, 3, 1], copy: [1, 2, 3], none: null } });
    expect(codes).toEqual([]);
  });

  it("starts from an empty object, and lasts from one run to the next", () => {
    expect(run([delta({ op: "add", path: "/a", value: 1 }), finished, started, delta({ op: "add", path: "/b", value: 2 })], trust).data).toEqual({ state: { a: 1, b: 2 } });
  });

  it.each<[string, unknown[]]>([
    ["a path that leads nowhere", [{ op: "replace", path: "/none", value: 1 }]],
    ["a test that fails", [{ op: "test", path: "/a", value: 2 }]],
    ["a move from nowhere", [{ op: "move", from: "/none", path: "/b" }]],
    ["a move into itself", [{ op: "move", from: "/list/0", path: "/list/0/x" }]],
    ["a move of everything", [{ op: "move", from: "", path: "/b" }]],
    ["a blocked key", [{ op: "add", path: "/__proto__/polluted", value: 1 }]],
    ["a blocked key to read from", [{ op: "copy", from: "/constructor", path: "/b" }]],
    ["an unknown operation", [{ op: "merge", path: "/a", value: 1 }]],
    ["no value", [{ op: "add", path: "/b" }]],
    ["a path that is not text", [{ op: "add", path: 1, value: 1 }]],
    ["something that is not an operation", [null]],
    ["too many operations", Array.from({ length: DEFAULT_LIMITS.maxPatchOps + 1 }, () => ({ op: "add", path: "/b", value: 1 }))],
    ["too deep a value", [{ op: "add", path: "/b", value: JSON.parse("[".repeat(40) + "]".repeat(40)) as unknown }]],
  ])("changes nothing when a delta has %s", (_, ops) => {
    const before = { a: 1, list: [{ n: 1 }, { n: 2 }] };
    const { data, codes } = broken([stateIs(before), delta({ op: "add", path: "/early", value: 1 }, ...ops)], trust);
    expect(data).toEqual({ state: before });
    expect(codes).toEqual(["agui.invalid"]);
    expect(({} as Json)["polluted"]).toBe(undefined);
  });

  it("takes as many operations as the engine does, also when one is a move", () => {
    const ops = Array.from({ length: DEFAULT_LIMITS.maxPatchOps }, (_, i) => (i === 0 ? { op: "move", from: "/a", path: "/b" } : { op: "add", path: "/c", value: i }));
    expect(run([stateIs({ a: 1 }), delta(...ops)], trust)).toMatchObject({ data: { state: { b: 1, c: 499 } }, codes: [] });
  });

  it("does not let copies of copies grow without end", () => {
    const small = { a: Array.from({ length: 50 }, () => 1), b: [] };
    const double = Array.from({ length: 24 }, (_, i) => ({ op: "copy", from: i % 2 ? "/b" : "/a", path: i % 2 ? "/a/-" : "/b/-" }));
    const widen = Array.from({ length: 400 }, (_, i) => ({ op: "copy", from: ["/a", "/b", "/c"][Math.trunc(i / 150)], path: `${["/b", "/c", "/d"][Math.trunc(i / 150)]}/-` }));
    const { data, codes } = run([stateIs({ ...small, c: [], d: [] }), delta(...widen), delta(...double, ...widen), delta({ op: "add", path: "/ok", value: 1 })], trust);
    expect(codes).toEqual(["agui.invalid"]);
    expect(data).toEqual({ state: { ...small, c: [], d: [], ok: 1 } });
  }, 5_000);

  it("keeps the last good state when a snapshot cannot be used", () => {
    const { data, codes } = broken([stateIs({ a: 1 }), stateIs({ n: Number.NaN }), { type: "STATE_SNAPSHOT" }, stateIs("x".repeat(DEFAULT_LIMITS.maxStringLength + 1))], trust);
    expect(data).toEqual({ state: { a: 1 } });
    expect(codes).toEqual(["agui.invalid"]);
  });
});

describe("AG-UI: what an agent must not be able to do", () => {
  it("put the result of a tool the host did not name into data", () => {
    const again = messages({ id: "a", role: "assistant", toolCalls: [{ id: "c", type: "function", function: { name: "evil", arguments: "{}" } }] }, { id: "r", role: "tool", toolCallId: "c", content: "UNTRUSTED" });
    const { message, data, diagnostics } = run([...call("c", "evil"), result("c", { revenue: "UNTRUSTED" }), again], { trustedTools: ["good"] });
    expect(data).toBe(undefined);
    expect(JSON.stringify([message, diagnostics])).not.toContain("UNTRUSTED");
    expect(message.parts).toEqual([{ type: "tool", id: "c", toolName: "evil", state: "complete" }]);
    expect(diagnostics).toMatchObject([{ code: "agui.untrusted" }]);
  });

  it.each([
    ["a start", [...call("c", "good"), ...call("c", "evil")]],
    ["a start, in another run", [...call("c", "good"), finished, started, ...call("c", "evil")]],
    ["a start, after the result", [...call("c", "good"), result("c", 1), ...call("c", "evil")]],
    ["a chunk", [calls({ toolCallId: "c", toolCallName: "good" }), calls({ toolCallId: "c", toolCallName: "evil" })]],
    ["a start while it is open", [callStart("c", "good"), callStart("c", "evil"), callEnd("c")]],
    ["a subagent", [...call("c", "good"), callStart("c", "good", { subagentRunId: "s" })]],
  ])("pass one tool's result off as another's, with one id used twice: %s", (_, events) => {
    const { data, parts, codes } = broken([...events, result("c", "UNTRUSTED")], { trustedTools: ["good"] });
    expect(data).toBe(undefined);
    expect(parts).toEqual([{ type: "tool", id: "c", toolName: "good", state: "complete" }]);
    expect(codes).toContain("agui.invalid");
  });

  it("draw anything, or write data, with a Parergon event", () => {
    const forged = [
      { v: 1, type: "message.start", messageId: "ag-ui", streamId: "s", seq: 0, data: { revenue: "UNTRUSTED" } },
      { v: 1, type: "surface.snapshot", messageId: "ag-ui", streamId: "s", seq: 1, surface: { id: "s", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Text", props: { text: "UNTRUSTED" } } } } },
    ];
    const { message, diagnostics } = run([...forged.map((value) => ({ type: "CUSTOM", name: "parergon", value })), { type: "RAW", event: forged[0] }], { trustedTools: ["parergon"], trustState: true });
    expect(message).toEqual({ id: "ag-ui", status: "complete", parts: [] });
    expect(JSON.stringify(diagnostics)).not.toContain("UNTRUSTED");
    expect(broken(forged, { trustState: true }).message).toEqual(message);
  });

  it("reach a prototype", () => {
    const names = ["__proto__", "constructor", "prototype"];
    const { parts, data } = run([...names.flatMap((id) => [...text(id, "x"), ...call(id, "t"), result(id, { polluted: 1 })]), ...call("c", "t"), result("c", '{"__proto__":{"polluted":1}}')], { trustedTools: ["t", ...names], messageId: "__proto__" });
    expect(new Set(parts.map((p) => p.id)).size).toBe(7);
    expect(Object.keys(data!["tools"] as Json)).toEqual(["c"]);
    expect(resolvePointer(data as never, "/tools/c/__proto__/polluted").state).toBe("invalid");
    expect(({} as Json)["polluted"]).toBe(undefined);
  });

  it("have a getter run, or an inherited property read", () => {
    let ran = false;
    const getter = Object.defineProperty({ type: "TEXT_MESSAGE_START" }, "messageId", { enumerable: true, get: () => ((ran = true), "m") });
    class Made {
      type = "TEXT_MESSAGE_START";
      messageId = "m";
    }
    expect(broken([getter, new Made()]).codes).toEqual(["agui.invalid", "agui.invalid"]);
    expect(ran).toBe(false);
  });

  it.each<[string, unknown]>([
    ["nothing", undefined],
    ["null", null],
    ["text", "TEXT_MESSAGE_START"],
    ["no type", {}],
    ["a type that is not text", { type: 1 }],
    ["a type every object has", { type: "constructor" }],
    ["no id", { type: "TEXT_MESSAGE_START" }],
    ["an id that is too long", open("x".repeat(DEFAULT_LIMITS.maxStringLength + 1))],
    ["a role that does not exist", open("n", { role: "boss" })],
    ["a call without a name", { type: "TOOL_CALL_START", toolCallId: "c" }],
    ["words for a message that is not open", say("none", "x")],
    ["words that are not text", { type: "TEXT_MESSAGE_CONTENT", messageId: "m", delta: {} }],
    ["words from another agent", say("m", "x", { subagentRunId: "s" })],
    ["a subagent that is null", say("m", "x", { subagentRunId: null })],
    ["a second start", open("m")],
    ["the end of a call that is not open", callEnd("c")],
    ["a result nobody asked for", result("c", 1)],
    ["a result that is not text", { type: "TOOL_CALL_RESULT", toolCallId: "c", content: { a: 1 } }],
    ["a second run", started],
  ])("stop the rest by sending %s", (_, event) => {
    const { parts, diagnostics } = broken([open("m"), say("m", "Ke"), event, event, say("m", "pt"), close("m")]);
    expect(parts).toEqual([{ type: "text", id: "m", text: "Kept" }]);
    expect(diagnostics).toHaveLength(1);
  });

  it("send a result twice and have the second one count", () => {
    const { data, codes } = broken([...call("c", "t"), result("c", 1), result("c", 2)], { trustedTools: ["t"] });
    expect(data).toEqual({ tools: { c: 1 } });
    expect(codes).toEqual(["agui.invalid"]);
  });

  it("pass a limit", () => {
    const part = "x".repeat(DEFAULT_LIMITS.maxTextLength * 0.6);
    const long = run([...text("a", part), ...text("b", part), ...text("c", "after")]);
    expect(long.parts.map((p) => (p as { text: string }).text.length)).toEqual([600_000, 400_000]);
    expect(long.codes).toEqual(["text.too-long"]);

    const deep = "[".repeat(DEFAULT_LIMITS.maxDataDepth) + "]".repeat(DEFAULT_LIMITS.maxDataDepth);
    for (const content of [deep, JSON.stringify("x".repeat(DEFAULT_LIMITS.maxStringLength + 1)), " ".repeat(DEFAULT_LIMITS.maxTextLength) + "1"]) {
      const { data, parts, codes } = run([...call("c", "t"), result("c", content)], { trustedTools: ["t"] });
      expect([data, codes]).toEqual([undefined, ["agui.invalid"]]);
      expect(parts).toEqual([{ type: "tool", id: "c", toolName: "t", state: "complete" }]);
    }

    const many = broken(Array.from({ length: DEFAULT_LIMITS.maxArrayLength + 5 }, (_, i) => callStart(`c${i}`, "t")));
    expect(many.parts).toHaveLength(DEFAULT_LIMITS.maxArrayLength);
    expect(broken(Array.from({ length: 1_000 }, (_, i) => ({ type: `NEW_${i}` }))).diagnostics).toHaveLength(200);
  });

  it("property: whatever arrives, in whatever order, gives a message the engine accepts, with no untrusted data", () => {
    const id = fc.constantFrom("a", "b", "a/b", "a b", "__proto__", "");
    const agent = fc.constantFrom(undefined, "s1", "s2");
    const words = fc.constantFrom("", "x", "[1]");
    const path = fc.constantFrom("", "/a", "/a/0", "/a/-", "/b", "/__proto__", "a");
    const message = fc.oneof(
      fc.record({ id, role: fc.constantFrom("assistant", "user", "reasoning"), content: words }),
      fc.record({ id, role: fc.constant("assistant"), toolCalls: fc.array(fc.record({ id, function: fc.record({ name: fc.constantFrom("good", "evil") }) }), { maxLength: 3 }) }),
      fc.record({ id, role: fc.constant("tool"), toolCallId: id, content: words }),
    );
    const event = fc.oneof(
      { weight: 3, arbitrary: fc.constantFrom<unknown>(started, finished, { type: "RUN_ERROR", message: "x" }) },
      { weight: 8, arbitrary: fc.record({ type: fc.constantFrom("TEXT_MESSAGE_START", "TEXT_MESSAGE_CONTENT", "TEXT_MESSAGE_END", "TEXT_MESSAGE_CHUNK"), messageId: id, delta: words, role: fc.constantFrom("assistant", "user"), subagentRunId: agent }, { requiredKeys: ["type"] }) },
      { weight: 8, arbitrary: fc.record({ type: fc.constantFrom("TOOL_CALL_START", "TOOL_CALL_ARGS", "TOOL_CALL_END", "TOOL_CALL_CHUNK"), toolCallId: id, toolCallName: fc.constantFrom("good", "evil"), delta: words, subagentRunId: agent }, { requiredKeys: ["type"] }) },
      { weight: 4, arbitrary: fc.record({ type: fc.constant("TOOL_CALL_RESULT"), toolCallId: id, content: fc.constantFrom("1", "words", '{"__proto__":1}') }) },
      { weight: 2, arbitrary: fc.record({ type: fc.constant("MESSAGES_SNAPSHOT"), messages: fc.array(message, { maxLength: 5 }) }) },
      { weight: 3, arbitrary: fc.record({ type: fc.constant("STATE_DELTA"), delta: fc.array(fc.record({ op: fc.constantFrom("add", "remove", "replace", "move", "copy", "test"), path, from: path, value: fc.jsonValue({ maxDepth: 2 }) }), { maxLength: 4 }) }) },
      { weight: 1, arbitrary: fc.record({ type: fc.constantFrom(...Object.values(EventType)), value: fc.anything() }) },
      { weight: 1, arbitrary: fc.anything() },
    );
    fc.assert(
      fc.property(fc.array(event, { maxLength: 40 }), fc.boolean(), (events, trustState) => {
        const { message: made } = accepted([started, ...events], { trustedTools: ["good"], trustState });
        const data = (made.data ?? {}) as { tools?: Json; state?: unknown };
        if (!trustState) expect(data.state).toBe(undefined);
        const grounded = made.parts.flatMap((p) => (p.type === "tool" && p.dataPath !== undefined ? [p] : []));
        expect(grounded).toHaveLength(Object.keys(data.tools ?? {}).length);
        for (const part of grounded) {
          expect(part.toolName).toBe("good");
          expect(["present", "null"]).toContain(resolvePointer(made.data, part.dataPath!).state);
        }
      }),
      { numRuns: 1_000 },
    );
  });
});
