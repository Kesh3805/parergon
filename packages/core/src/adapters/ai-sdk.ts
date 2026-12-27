/**
 * AI SDK `UIMessage` → NormalizedMessageInput snapshot adapter (PRD §5, PC-3; P0).
 *
 * Structural types only: the `ai` package is not imported, so core keeps zero dependencies.
 * Data grounding: only outputs of host-trusted tools (and trusted `data-*` parts) enter message
 * data. Untrusted tool output never does; its ToolPart carries state but no dataPath.
 */
import { formatPointer, parsePointer } from "../bindings/pointer.js";
import { BLOCKED_KEYS, checkJsonValue, isPlainObject } from "../protocol/guards.js";
import { DEFAULT_LIMITS } from "../protocol/limits.js";
import type { JsonValue, Part, ToolPart } from "../protocol/types.js";
import type { NormalizedMessageInput } from "../stream/message.js";

export type UIToolStateLike = "input-streaming" | "input-available" | "approval-requested" | "approval-responded" | "output-available" | "output-error" | "output-denied";

export interface UITextPartLike {
  readonly type: "text";
  readonly text: string;
  readonly state?: "streaming" | "done";
}

export interface UIToolPartLike {
  readonly type: `tool-${string}`;
  readonly toolCallId: string;
  readonly state: UIToolStateLike;
  readonly input?: unknown;
  readonly output?: unknown;
  readonly errorText?: string;
  /** The tool is still working, and another output takes the place of this one. */
  readonly preliminary?: boolean;
}

export interface UIDynamicToolPartLike {
  readonly type: "dynamic-tool";
  readonly toolName: string;
  readonly toolCallId: string;
  readonly state: UIToolStateLike;
  readonly input?: unknown;
  readonly output?: unknown;
  readonly errorText?: string;
  /** The tool is still working, and another output takes the place of this one. */
  readonly preliminary?: boolean;
}

export interface UIDataPartLike {
  readonly type: `data-${string}`;
  readonly id?: string;
  readonly data: unknown;
}

/** Other parts (reasoning, file, source-url, source-document, step-start, …) are ignored. */
export interface UIOtherPartLike {
  readonly type: string;
  readonly [key: string]: unknown;
}

export type UIMessagePartLike = UITextPartLike | UIToolPartLike | UIDynamicToolPartLike | UIDataPartLike | UIOtherPartLike;

export interface UIMessageLike {
  readonly id: string;
  readonly role: string;
  readonly parts: readonly UIMessagePartLike[];
}

export interface FromUIMessageOptions {
  /** Tool names (and `data-*` part names) whose payloads the host trusts as grounded data. */
  readonly trustedTools?: readonly string[];
  /** JSON Pointer under which `/tools` and `/data` are placed. Default "" (the data root). */
  readonly dataRoot?: string;
}

const ID_UNSAFE = /[^A-Za-z0-9_.:-]/g;
const MAX_ID = DEFAULT_LIMITS.maxIdLength;

/** Maps any string onto the id alphabet; never empty and never a blocked key. */
export function sanitizeId(value: unknown): string {
  let id = (typeof value === "string" ? value : "").replace(ID_UNSAFE, "_").slice(0, MAX_ID);
  if (id.length === 0) id = "_";
  if (BLOCKED_KEYS.has(id)) id = `_${id}`;
  return id;
}

export function uniqueId(base: string, index: number, seen: Set<string>): string {
  let id = base;
  if (seen.has(id)) {
    const suffix = `_${index}`;
    id = base.slice(0, MAX_ID - suffix.length) + suffix;
    for (let n = 2; seen.has(id); n++) {
      const more = `_${index}_${n}`;
      id = base.slice(0, MAX_ID - more.length) + more;
    }
  }
  seen.add(id);
  return id;
}

/** Own-property read; never touches prototypes or accessors. */
export function own(part: Record<string, unknown>, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(part, key);
  return descriptor && "value" in descriptor ? descriptor.value : undefined;
}

function setOwn(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
}

const TOOL_STATE: Readonly<Record<string, ToolPart["state"]>> = {
  "input-streaming": "pending",
  "input-available": "pending",
  "approval-requested": "pending",
  "approval-responded": "pending",
  "output-available": "complete",
  "output-error": "error",
  "output-denied": "error",
};

export function fromUIMessage(message: UIMessageLike, options: FromUIMessageOptions = {}): NormalizedMessageInput {
  const trusted = new Set(Array.isArray(options.trustedTools) ? options.trustedTools.filter((t) => typeof t === "string") : []);
  const rootParse = parsePointer(options.dataRoot ?? "");
  if (!rootParse.ok || rootParse.tokens.some((t) => BLOCKED_KEYS.has(t))) throw new TypeError("fromUIMessage: dataRoot must be a valid JSON Pointer without blocked keys");
  const rootTokens = rootParse.tokens;
  // Depth left for a payload below <root>/<tools|data>/<key>.
  const payloadDepth = DEFAULT_LIMITS.maxDataDepth - rootTokens.length - 2;

  const tools: Record<string, unknown> = {};
  const dataParts: Record<string, unknown> = {};
  let hasTools = false;
  let hasData = false;
  const isGroundable = (value: unknown): boolean => value !== undefined && payloadDepth >= 0 && checkJsonValue(value, DEFAULT_LIMITS, payloadDepth) === undefined;

  const parts: Part[] = [];
  const seen = new Set<string>();
  let streaming = false;
  const rawParts: readonly unknown[] = isPlainObject(message) && Array.isArray(own(message as unknown as Record<string, unknown>, "parts")) ? (message.parts as readonly unknown[]) : [];

  for (let index = 0; index < rawParts.length; index++) {
    const part = rawParts[index];
    if (!isPlainObject(part)) continue;
    const type = own(part, "type");
    if (typeof type !== "string") continue;

    if (type === "text") {
      const text = own(part, "text");
      if (typeof text !== "string") continue;
      if (own(part, "state") === "streaming") streaming = true;
      parts.push({ type: "text", id: uniqueId(`text-${index}`, index, seen), text });
      continue;
    }

    const isDynamic = type === "dynamic-tool";
    if (isDynamic || (type.startsWith("tool-") && type.length > 5)) {
      const toolName = isDynamic ? own(part, "toolName") : type.slice(5);
      const toolCallId = own(part, "toolCallId");
      const said = own(part, "state");
      // An output that is not the last one yet is not a figure to show as an answer.
      const rawState = said === "output-available" && own(part, "preliminary") === true ? "input-available" : said;
      if (typeof toolName !== "string" || typeof toolCallId !== "string" || typeof rawState !== "string") continue;
      if (rawState === "input-streaming" || rawState === "input-available") streaming = true;
      const state = TOOL_STATE[rawState] ?? "pending";
      const tool: { -readonly [K in keyof ToolPart]: ToolPart[K] } = { type: "tool", id: uniqueId(sanitizeId(toolCallId), index, seen), toolName, state };
      if (state === "error") {
        const errorText = own(part, "errorText");
        if (typeof errorText === "string") tool.errorText = errorText.slice(0, DEFAULT_LIMITS.maxStringLength);
      }
      const output = own(part, "output");
      if (rawState === "output-available" && trusted.has(toolName) && !BLOCKED_KEYS.has(toolCallId) && isGroundable(output)) {
        setOwn(tools, toolCallId, output);
        hasTools = true;
        tool.dataPath = formatPointer([...rootTokens, "tools", toolCallId]);
      }
      parts.push(tool);
      continue;
    }

    if (type.startsWith("data-") && type.length > 5) {
      const name = type.slice(5);
      const data = own(part, "data");
      if (trusted.has(name) && !BLOCKED_KEYS.has(name) && isGroundable(data)) {
        setOwn(dataParts, name, data); // last write wins
        hasData = true;
      }
      continue;
    }
    // reasoning, file, source-url, source-document, step-start and unknown parts are ignored.
  }

  const result: { -readonly [K in keyof NormalizedMessageInput]: NormalizedMessageInput[K] } = {
    id: sanitizeId(isPlainObject(message) ? own(message as unknown as Record<string, unknown>, "id") : undefined),
    parts,
    status: streaming ? "streaming" : "complete",
  };
  if (hasTools || hasData) {
    const payload: Record<string, unknown> = {};
    if (hasTools) setOwn(payload, "tools", tools);
    if (hasData) setOwn(payload, "data", dataParts);
    let data: Record<string, unknown> = payload;
    for (let i = rootTokens.length - 1; i >= 0; i--) {
      const wrapper: Record<string, unknown> = {};
      setOwn(wrapper, rootTokens[i]!, data);
      data = wrapper;
    }
    result.data = data as JsonValue;
  }
  return result;
}
