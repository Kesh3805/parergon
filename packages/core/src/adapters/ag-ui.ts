/**
 * AG-UI 1.0 events → NormalizedMessageInput adapter (PRD P14). A declared subset: text, tool calls,
 * runs, the messages snapshot and, if the host asks, state. Any other event is named in the
 * diagnostics and has no effect. That includes CUSTOM: a surface or a Parergon event found there
 * may have been written by a model, so only the host may decide to use it.
 *
 * The trust model is that of `fromUIMessage`: a tool's result enters message data only when the host
 * named the tool. In AG-UI the agent's server reports both the tool's name and its result, so naming
 * a tool is also trusting that server. State is written by the agent, and often by its model, so it
 * is left out unless the host says otherwise.
 *
 * AG-UI ends the run on a malformed event. Here the event is refused and reported and the rest is
 * kept, because an answer that is nearly whole is more use to a reader than none.
 */
import { formatPointer, parsePointer } from "../bindings/pointer.js";
import { resolvePointer } from "../bindings/resolve.js";
import { applyDataPatch } from "../json/patch.js";
import { put } from "../json/put.js";
import { diag, type Diagnostic, type DiagnosticCode, type DiagnosticSeverity } from "../protocol/diagnostics.js";
import { BLOCKED_KEYS, checkJsonValue, isPlainObject } from "../protocol/guards.js";
import { DEFAULT_LIMITS, type Limits } from "../protocol/limits.js";
import type { DataPatchOp, JsonValue, MessageStatus, Part } from "../protocol/types.js";
import type { NormalizedMessageInput } from "../stream/message.js";
import { own, sanitizeId, uniqueId } from "./ai-sdk.js";

export interface AGUIOptions {
  /** Names of the tools whose results the host trusts as data. They are put under `/tools`, by call id. */
  readonly trustedTools?: readonly string[];
  /** Puts the agent's state under `/state`. Only for an agent whose model cannot write to its state. Default false. */
  readonly trustState?: boolean;
  /** JSON Pointer under which `/tools` and `/state` are placed. Default "" (the data root). */
  readonly dataRoot?: string;
  readonly messageId?: string;
}

export interface AGUIResult {
  readonly message: NormalizedMessageInput;
  /** Everything refused, ignored or left out. Each is listed once, however often it happened. */
  readonly diagnostics: readonly Diagnostic[];
}

export interface AGUISession {
  /** Applies one event, or several in order. Input is untrusted. */
  readonly push: (event: unknown) => void;
  /** The stream has closed. A run that never finished is now an answer that stopped early. */
  readonly end: () => void;
  /** The answer so far. Parts that did not change keep their identity. */
  readonly snapshot: () => AGUIResult;
}

type Kind = "text" | "tool";

/** A message or a tool call, from its first event on. */
interface Item {
  readonly kind: Kind;
  readonly id: string;
  readonly partId: string;
  /** The role of a message, or the name of a tool. */
  readonly label: string;
  /** The subagent it belongs to. Undefined: the agent itself. */
  readonly owner: string | undefined;
  open: boolean;
  /** Opened by a chunk, which has no end event: what arrives next may close it. */
  chunked: boolean;
  text: string;
  answer: { readonly value?: unknown; readonly error?: string } | undefined;
  /** Two calls claimed this id, so it is not known which of them a result answers. */
  disputed: boolean;
  part: Part | undefined;
}

const MAX_NOTES = 200;
/** The most values a state may hold for `copy` to add to it: copies of copies grow far faster than what was sent. */
const MAX_COPIED_STATE = 100_000;
const ROLES: ReadonlySet<unknown> = new Set(["assistant", "user", "system", "developer"]);
/** The events that end a chunked message or call, among those of the same agent. Other events leave it open. */
const ENDS_CHUNKS = /^(TEXT_MESSAGE_|TOOL_CALL_|STEP_|STATE_|CUSTOM$|REASONING_(?!ENCRYPTED)|SUBAGENT_(FINISHED|ERROR)$)/;

function holdsMoreThan(limit: number, values: unknown[]): boolean {
  for (let count = 1; values.length > 0; count++) {
    if (count > limit) return true;
    const value = values.pop();
    if (typeof value === "object" && value !== null) for (const item of Object.values(value)) values.push(item);
  }
  return false;
}

/** RFC 6902, all or nothing. The engine's own patch has no `move` or `copy`, so they become `remove` and `add`. */
function patchState(state: unknown, delta: unknown, limits: Limits): { readonly value: unknown } | undefined {
  if (!Array.isArray(delta) || delta.length > limits.maxPatchOps) return undefined;
  let value = state;
  let batch: DataPatchOp[] = [];
  const flush = (): boolean => {
    if (batch.length === 0) return true;
    // One more than the limit, because a `move` counts as two.
    const result = applyDataPatch(value as JsonValue, batch, { ...limits, maxPatchOps: limits.maxPatchOps + 1 });
    if (result.ok) value = result.value;
    batch = [];
    return result.ok;
  };
  for (const raw of delta as unknown[]) {
    if (!isPlainObject(raw)) return undefined;
    const op = own(raw, "op");
    const path = own(raw, "path");
    if (typeof path !== "string") return undefined;
    if (op === "remove") batch.push({ op, path });
    else if (op === "add" || op === "replace" || op === "test") batch.push({ op, path, value: own(raw, "value") as JsonValue });
    else if (op === "move" || op === "copy") {
      const from = own(raw, "from");
      // Nothing can be moved into itself. Without this check the item after it in a list would receive it.
      if (typeof from !== "string" || (op === "move" && path.startsWith(`${from}/`)) || !flush()) return undefined;
      const found = resolvePointer(value, from);
      if (found.state !== "present" && found.state !== "null") return undefined;
      const moved = (found.state === "present" ? found.value : null) as JsonValue;
      if (op === "move") batch.push({ op: "remove", path: from });
      else if (holdsMoreThan(MAX_COPIED_STATE, [value, moved])) return undefined;
      batch.push({ op: "add", path, value: moved });
    } else return undefined;
  }
  return flush() ? { value } : undefined;
}

/** The text of a tool's result, which is a string or a list of parts. Undefined: malformed. */
function resultText(content: unknown): { readonly text: string; readonly lossy: boolean } | undefined {
  if (typeof content === "string") return { text: content, lossy: false };
  if (!Array.isArray(content)) return undefined;
  let text = "";
  let lossy = false;
  for (const part of content as unknown[]) {
    if (!isPlainObject(part)) return undefined;
    const piece = own(part, "text");
    if (own(part, "type") !== "text") lossy = true;
    else if (typeof piece === "string") text += piece;
    else return undefined;
  }
  return { text, lossy };
}

/** AG-UI sends structured results as JSON in a string. A string that is not JSON is the result itself. */
function parseResult(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export function createAGUISession(options: AGUIOptions = {}): AGUISession {
  const trusted = new Set(Array.isArray(options.trustedTools) ? options.trustedTools.filter((t) => typeof t === "string") : []);
  const root = parsePointer(options.dataRoot ?? "");
  if (!root.ok || root.tokens.some((t) => BLOCKED_KEYS.has(t))) throw new TypeError("createAGUISession: dataRoot must be a valid JSON Pointer without blocked keys");
  const limits = DEFAULT_LIMITS;
  /** Depth left for a value at `<root>/state`. A tool's result is one level further down. */
  const stateDepth = limits.maxDataDepth - root.tokens.length - 1;
  const fits = (value: unknown, depth: number): boolean => value !== undefined && depth >= 0 && checkJsonValue(value, limits, depth) === undefined;

  const notes = new Map<string, Diagnostic>();
  let items = new Map<string, Item>();
  let partIds = new Set<string>();
  let textLength = 0;
  /** The chunked item still open for each subagent, or for the agent itself (undefined). */
  const chunks = new Map<string | undefined, Item>();
  let run: "waiting" | "open" | "finished" | "failed" = "waiting";
  let error: string | undefined;
  // The baseline AG-UI gives a run that was started without state.
  let state: unknown = {};
  let hasState = false;
  let data: JsonValue | undefined;
  let dataChanged = false;
  let ended = false;

  // A stream repeats itself, token after token, so the same thing is said once.
  const note = (code: DiagnosticCode, severity: DiagnosticSeverity, message: string): undefined => {
    const key = `${code} ${message}`;
    if (notes.size < MAX_NOTES && !notes.has(key)) notes.set(key, diag(code, severity, message));
  };
  const invalid = (message: string): undefined => note("agui.invalid", "error", message);
  const unsupported = (message: string) => note("agui.unsupported", "info", message);
  const text = (from: Record<string, unknown>, key: string): string | undefined => {
    const value = own(from, key);
    return typeof value === "string" && value.length <= limits.maxStringLength ? value : undefined;
  };

  const keyOf = (kind: Kind, id: string) => `${kind}:${id}`;

  const closeChunk = (owner: string | undefined) => {
    const item = chunks.get(owner);
    if (item) item.open = false;
    chunks.delete(owner);
  };

  const dispute = (item: Item) => {
    item.disputed = true;
    dataChanged = true;
    item.part = undefined;
    invalid(item.kind === "tool" ? "Two different tool calls used one id, so no result is used for it" : "Two different messages used one id; the second was ignored");
  };

  /** Opens a message or a call, or opens it again: AG-UI lets a closed one continue. */
  const begin = (kind: Kind, id: string, label: string, owner: string | undefined, chunked: boolean): Item | undefined => {
    const key = keyOf(kind, id);
    let item = items.get(key);
    if (!item) {
      if (items.size >= limits.maxArrayLength) return invalid("Too many messages and tool calls; the rest were ignored");
      item = { kind, id, partId: uniqueId(sanitizeId(id), items.size, partIds), label, owner, open: true, chunked, text: "", answer: undefined, disputed: false, part: undefined };
      items.set(key, item);
      if (kind === "text" && label !== "assistant") unsupported(`Messages with the role "${label}" are not shown`);
      return item;
    }
    if (item.label !== label || item.owner !== owner) return void dispute(item);
    if (item.open) return invalid("A message or tool call was started twice");
    item.open = true;
    item.chunked = chunked;
    if (item.answer) {
      // Its earlier result answered the earlier arguments.
      item.answer = undefined;
      item.part = undefined;
      dataChanged = true;
    }
    return item;
  };

  const append = (item: Item, delta: string) => {
    if (item.kind === "tool" || item.label !== "assistant") return; // arguments, and other people's words, are not kept
    const room = limits.maxTextLength - textLength;
    if (delta.length > room) note("text.too-long", "error", "The text was cut at maxTextLength");
    const added = delta.slice(0, room);
    if (added === "") return;
    item.text += added;
    textLength += added.length;
    item.part = undefined;
  };

  const answer = (id: string, result: { readonly text: string; readonly lossy: boolean }, failure?: string) => {
    const item = items.get(keyOf("tool", id));
    if (!item) return invalid("A result arrived for a tool call that was never started");
    if (item.answer) return invalid("A tool call was answered twice; the first result stands");
    item.part = undefined;
    if (failure !== undefined) {
      item.answer = { error: failure.slice(0, limits.maxStringLength) };
      return;
    }
    item.answer = {};
    if (!trusted.has(item.label)) return note("agui.untrusted", "info", `The results of "${item.label.slice(0, 64)}" were left out: it is not in trustedTools`);
    if (result.lossy) unsupported("Only the text of a tool's result is used; other content was left out");
    const value = result.text.length > limits.maxTextLength ? undefined : parseResult(result.text);
    if (BLOCKED_KEYS.has(id) || !fits(value, stateDepth - 1)) return invalid("A tool's result could not be used as data: its id is reserved, or it is too large or too deep");
    item.answer = { value };
    dataChanged = true;
  };

  const start = (kind: Kind, event: Record<string, unknown>, owner: string | undefined) => {
    const id = text(event, kind === "text" ? "messageId" : "toolCallId");
    const label = kind === "tool" ? text(event, "toolCallName") : own(event, "role") === undefined ? "assistant" : text(event, "role");
    if (id === undefined || label === undefined || (kind === "text" && !ROLES.has(label))) return invalid("A message or tool call was started without a usable id, role or name");
    begin(kind, id, label, owner, false);
  };

  /** Undefined: the event continues nothing that is open, or claims to come from another agent. */
  const openItem = (kind: Kind, event: Record<string, unknown>, owner: string | undefined): Item | undefined => {
    const id = text(event, kind === "text" ? "messageId" : "toolCallId");
    const item = id === undefined ? undefined : items.get(keyOf(kind, id));
    if (item?.open && (owner === undefined || owner === item.owner)) return item;
    return invalid("An event continued a message or tool call that is not open");
  };

  const chunk = (kind: Kind, event: Record<string, unknown>, owner: string | undefined) => {
    const idKey = kind === "text" ? "messageId" : "toolCallId";
    const labelKey = kind === "text" ? "role" : "toolCallName";
    const id = text(event, idKey);
    const label = text(event, labelKey);
    const delta = own(event, "delta");
    const unusable = (own(event, idKey) !== undefined && id === undefined) || (own(event, labelKey) !== undefined && label === undefined) || (delta !== undefined && typeof delta !== "string");
    if (unusable || (kind === "text" && label !== undefined && !ROLES.has(label))) return invalid("A chunk was malformed");

    // A chunk without an id continues the agent's own stream. Failing that, the only one there is.
    const sameKind = [...chunks.values()].filter((c) => c.kind === kind);
    const current = id !== undefined ? items.get(keyOf(kind, id)) : (sameKind.find((c) => c.owner === owner) ?? (owner === undefined && sameKind.length === 1 ? sameKind[0] : undefined));
    let item: Item | undefined;
    if (current?.open && current.chunked && (owner === undefined || owner === current.owner)) {
      if (label !== undefined && label !== current.label) return dispute(current);
      item = current;
    } else {
      const opening = label ?? (kind === "text" ? "assistant" : undefined);
      if (id === undefined || opening === undefined) return invalid("A chunk had no id or name, and nothing to continue");
      closeChunk(owner);
      item = begin(kind, id, opening, owner, true);
      if (item) chunks.set(owner, item);
    }
    if (item && delta !== undefined) append(item, delta as string);
  };

  /**
   * The snapshot is the whole conversation, and this message is one answer in it, so what is taken
   * is what follows the last user message. It replaces what was there, in the snapshot's order:
   * many agents give a message a new id here, so places cannot be kept by id. A malformed message
   * refuses the whole snapshot, because a message missing from one is a message taken back.
   */
  const restate = (messages: unknown) => {
    const malformed = () => invalid("A messages snapshot was malformed and was ignored");
    if (!Array.isArray(messages) || messages.length > limits.maxArrayLength) return malformed();
    const list = messages as unknown[];
    let answerFrom = 0;
    list.forEach((m, index) => {
      if (isPlainObject(m) && own(m, "role") === "user") answerFrom = index + 1;
    });
    const steps: (() => void)[] = [];
    for (const message of list.slice(answerFrom)) {
      if (!isPlainObject(message)) return malformed();
      const id = text(message, "id");
      const role = text(message, "role");
      const owner = text(message, "subagentRunId");
      if (id === undefined || role === undefined) return malformed();
      if (role === "assistant") {
        const content = own(message, "content");
        const calls = own(message, "toolCalls") ?? [];
        if ((content !== undefined && typeof content !== "string") || !Array.isArray(calls)) return malformed();
        steps.push(() => {
          // Opening it again would add the second text to the first.
          const item = items.has(keyOf("text", id)) ? invalid("A messages snapshot held one message twice") : begin("text", id, role, owner, false);
          if (!item) return;
          append(item, content ?? "");
          item.open = false;
        });
        for (const call of calls as unknown[]) {
          const fn = isPlainObject(call) ? own(call, "function") : undefined;
          const callId = isPlainObject(call) ? text(call, "id") : undefined;
          const name = isPlainObject(fn) ? text(fn, "name") : undefined;
          if (callId === undefined || name === undefined) return malformed();
          steps.push(() => {
            const item = begin("tool", callId, name, owner, false);
            if (item) item.open = false;
          });
        }
      } else if (role === "tool") {
        const callId = text(message, "toolCallId");
        const result = resultText(own(message, "content"));
        const failure = own(message, "error");
        if (callId === undefined || !result || (failure !== undefined && typeof failure !== "string")) return malformed();
        steps.push(() => answer(callId, result, failure));
      } else steps.push(() => unsupported(`Messages with the role "${role.slice(0, 64)}" are not shown`));
    }

    const before = items;
    items = new Map();
    partIds = new Set();
    textLength = 0;
    dataChanged = true;
    for (const step of steps) step();
    for (const [key, old] of before) {
      const item = items.get(key);
      // A message still being written goes on being written.
      if (item) item.open = old.open;
      else if (old.open && old.kind === "text" && old.label !== "assistant" && items.size < limits.maxArrayLength) items.set(key, old);
      if (item && old.part && JSON.stringify(partOf(item)) === JSON.stringify(old.part)) item.part = old.part;
    }
  };

  const setState = (type: string, event: Record<string, unknown>) => {
    if (options.trustState !== true) return note("agui.untrusted", "info", "The agent's state was left out: trustState is not set");
    if (type === "STATE_SNAPSHOT") {
      const value = own(event, "snapshot");
      if (!fits(value, stateDepth)) return invalid("A state snapshot was not JSON, or was too large or too deep; the state is unchanged");
      state = value;
    } else {
      const next = patchState(state, own(event, "delta"), { ...limits, maxDataDepth: stateDepth });
      if (!next) return invalid("A state delta could not be applied; the state is unchanged, and may be out of date");
      state = next.value;
    }
    hasState = true;
    dataChanged = true;
  };

  const closeAll = (): boolean => {
    const open = [...items.values()].filter((item) => item.open);
    for (const item of open) item.open = false;
    return open.length > 0;
  };

  const apply = (event: unknown) => {
    if (ended) return invalid("An event arrived after the end");
    const type = isPlainObject(event) ? own(event, "type") : undefined;
    if (!isPlainObject(event) || typeof type !== "string") return invalid("An event was not an object with a type");
    const tag = own(event, "subagentRunId");
    const owner = text(event, "subagentRunId");
    if (tag !== undefined && owner === undefined) return invalid("An event had a subagentRunId that is not usable");

    const runLevel = type.startsWith("RUN_") || type === "MESSAGES_SNAPSHOT";
    if (runLevel) for (const key of [...chunks.keys()]) closeChunk(key);
    else if (ENDS_CHUNKS.test(type) && !type.endsWith("_CHUNK")) {
      // An event without a tag belongs to whoever opened what it continues.
      const continued = items.get(keyOf("text", text(event, "messageId") ?? "")) ?? items.get(keyOf("tool", text(event, "toolCallId") ?? ""));
      closeChunk(owner ?? continued?.owner);
    }

    switch (type) {
      case "RUN_STARTED":
        if (run === "open") return invalid("A run started before the last one finished");
        run = "open";
        error = undefined;
        return;
      case "RUN_FINISHED": {
        if (run !== "open") return invalid("A run finished that was not open");
        const outcome = own(event, "outcome");
        const ending = isPlainObject(outcome) ? own(outcome, "type") : undefined;
        // There is no status for a cancelled answer. It did stop early, which is what a reader is told of an error.
        run = ending === "cancelled" ? "failed" : "finished";
        if (closeAll()) invalid("The run finished with a message or tool call still open");
        if (ending === "cancelled") note("agui.unsupported", "warning", "The run was cancelled; the answer is marked as one that stopped early");
        if (ending === "interrupt") note("agui.unsupported", "warning", "The run is waiting for input, which the host must ask for");
        return;
      }
      case "RUN_ERROR": {
        if (run === "failed") return invalid("A run failed twice");
        run = "failed";
        closeAll();
        const message = own(event, "message");
        if (typeof message === "string") error = message.slice(0, limits.maxStringLength);
        else invalid("A run failed without a message");
        return;
      }
      case "TEXT_MESSAGE_START":
      case "TEXT_MESSAGE_CONTENT":
      case "TEXT_MESSAGE_END":
      case "TEXT_MESSAGE_CHUNK":
      case "TOOL_CALL_START":
      case "TOOL_CALL_ARGS":
      case "TOOL_CALL_END":
      case "TOOL_CALL_CHUNK":
      case "TOOL_CALL_RESULT":
      case "MESSAGES_SNAPSHOT":
      case "STATE_SNAPSHOT":
      case "STATE_DELTA":
        break;
      default:
        return unsupported(`The event "${type.slice(0, 64)}" is not supported`);
    }
    if (run !== "open") return invalid("An event arrived outside a run");

    const kind: Kind = type.startsWith("TEXT_") ? "text" : "tool";
    if (type === "MESSAGES_SNAPSHOT") restate(own(event, "messages"));
    else if (type.startsWith("STATE_")) setState(type, event);
    else if (type === "TOOL_CALL_RESULT") {
      const id = text(event, "toolCallId");
      const result = resultText(own(event, "content"));
      if (id === undefined || !result) return invalid("A tool's result was malformed");
      answer(id, result);
    } else if (type.endsWith("_START")) start(kind, event, owner);
    else if (type.endsWith("_CHUNK")) chunk(kind, event, owner);
    else {
      const item = openItem(kind, event, owner);
      const delta = own(event, "delta");
      if (!item) return;
      if (type.endsWith("_END")) item.open = false;
      else if (typeof delta === "string") append(item, delta);
      else invalid("An event had no text to add");
    }
  };

  const isGrounded = (item: Item) => !item.disputed && item.answer?.value !== undefined;

  const partOf = (item: Item): Part => {
    if (item.kind === "text") return { type: "text", id: item.partId, text: item.text };
    const failure = item.answer?.error;
    return {
      type: "tool",
      id: item.partId,
      toolName: item.label,
      state: failure !== undefined ? "error" : item.answer ? "complete" : "pending",
      ...(failure === undefined ? {} : { errorText: failure }),
      ...(isGrounded(item) ? { dataPath: formatPointer([...root.tokens, "tools", item.id]) } : {}),
    };
  };

  const buildData = (): JsonValue | undefined => {
    const tools: Record<string, unknown> = {};
    for (const item of items.values()) if (isGrounded(item)) put(tools, item.id, item.answer!.value);
    const payload = { ...(Object.keys(tools).length > 0 ? { tools } : {}), ...(hasState ? { state } : {}) };
    if (Object.keys(payload).length === 0) return undefined;
    return root.tokens.reduceRight<Record<string, unknown>>((inner, token) => {
      const wrapper = {};
      put(wrapper, token, inner);
      return wrapper;
    }, payload) as JsonValue;
  };

  return {
    push: (event) => (Array.isArray(event) ? event.forEach(apply) : apply(event)),
    end() {
      ended = true;
    },
    snapshot() {
      if (dataChanged) data = buildData();
      dataChanged = false;
      const parts: Part[] = [];
      for (const item of items.values()) {
        // Many agents open a message only to call a tool, so it has no text to show.
        if (item.kind === "tool" || item.text !== "") parts.push((item.part ??= partOf(item)));
      }
      // Without its last event a run cannot be called complete, even if its text looks whole.
      const status: MessageStatus = run === "finished" ? "complete" : run === "failed" || ended ? "error" : "streaming";
      const message: NormalizedMessageInput = {
        id: sanitizeId(options.messageId ?? "ag-ui"),
        status,
        parts,
        ...(data === undefined ? {} : { data }),
        ...(status === "error" && error !== undefined ? { error } : {}),
      };
      return { message, diagnostics: [...notes.values()] };
    },
  };
}

/** Converts a finished list of AG-UI events. For a live stream use `createAGUISession`. */
export function fromAGUI(events: readonly unknown[], options: AGUIOptions = {}): AGUIResult {
  const session = createAGUISession(options);
  session.push(events);
  session.end();
  return session.snapshot();
}
