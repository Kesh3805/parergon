/**
 * Every scenario, streaming or not, becomes a protocol event trace replayed through the real
 * engine store. Nothing here re-implements engine behaviour: it only records what the store did.
 */
import {
  compose,
  createEngineStore,
  fromUIMessage,
  type DataDescriptor,
  type DataPatchOp,
  type Diagnostic,
  type EngineStore,
  type Intent,
  type JsonValue,
  type Manifest,
  type Message,
  type NormalizedMessageInput,
  type Policy,
  type Registry,
  type StreamEvent,
  type Surface,
} from "@parergon/core";
import type { ParergonMode } from "@parergon/react";
import type { Example } from "./examples.js";

/** Must match the id @parergon/react gives a composed (Automatic mode) surface. */
export const COMPOSED_SURFACE_ID = "parergon-auto";

export interface ToolNote {
  readonly name: string;
  readonly callId: string;
  readonly trusted: boolean;
  readonly groundedAt?: string;
}

export interface Scenario {
  readonly messageId: string;
  readonly events: readonly StreamEvent[];
  readonly mode: ParergonMode;
  readonly descriptors: readonly DataDescriptor[] | undefined;
  /** True when the example itself is a recorded stream (not synthesised from a snapshot). */
  readonly recorded: boolean;
  readonly tools: readonly ToolNote[];
  /** Set when the payload cannot be turned into events at all. */
  readonly error?: string;
}

export type NodeChange = { readonly surfaceId: string; readonly nodeId: string; readonly change: "added" | "changed" | "removed" };

export interface Step {
  readonly index: number;
  readonly event: StreamEvent;
  readonly diagnostics: readonly Diagnostic[];
  readonly refused: boolean;
  /** Data pointers this event wrote ("" = the whole document). */
  readonly wrote: readonly string[];
  readonly nodes: readonly NodeChange[];
  readonly message: Message | undefined;
}

const envelope = (messageId: string, seq: number) => ({ v: 1 as const, messageId, streamId: "studio", seq });

/** Split prose into a few readable deltas so replays look like a stream. */
/**
 * Split text the way a model streams it: a few words per delta. Chunks end on
 * whitespace, so the replay also exercises partial Markdown tokens.
 */
export function chunkText(text: string, target = 6): string[] {
  const words = text.match(/\S+\s*|\s+/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    cur += w;
    if (cur.length >= target || w.includes("\n")) {
      out.push(cur);
      cur = "";
    }
  }
  if (cur) out.push(cur);
  return out.filter((p) => p.length > 0);
}

/** Replay pacing, in ms before an event is applied: tokens stream fast, structure lands with a beat. */
export function delayBefore(event: StreamEvent | undefined): number {
  switch (event?.type) {
    case "text.delta":
      return 22;
    case "message.start":
      return 180;
    case "message.end":
      return 160;
    case undefined:
      return 0;
    default:
      return 420;
  }
}

export function eventsFromMessage(input: NormalizedMessageInput, data: JsonValue | undefined): StreamEvent[] {
  const id = input.id;
  const events: StreamEvent[] = [];
  let seq = 0;
  const start: Record<string, unknown> = { ...envelope(id, seq++), type: "message.start" };
  const payloadData = data ?? input.data;
  if (payloadData !== undefined) start["data"] = payloadData;
  if (input.annotations) start["annotations"] = input.annotations;
  events.push(start as unknown as StreamEvent);
  for (const part of input.parts) {
    if (part.type === "text") {
      for (const delta of chunkText(part.text)) events.push({ ...envelope(id, seq++), type: "text.delta", partId: part.id, delta });
    } else if (part.type === "surface") {
      events.push({ ...envelope(id, seq++), type: "surface.snapshot", surface: part.surface });
    }
  }
  const end: Record<string, unknown> = { ...envelope(id, seq++), type: "message.end" };
  if (input.status === "error") {
    end["status"] = "error";
    if (input.error) end["error"] = input.error;
  }
  events.push(end as unknown as StreamEvent);
  return events;
}

type AnyPayload = { [key: string]: unknown };

export function scenarioOf(example: Example, payload: unknown): Scenario {
  const p = (payload ?? {}) as AnyPayload;
  const base = { mode: "auto" as ParergonMode, descriptors: undefined, recorded: false, tools: [] as ToolNote[] };
  try {
    if (example.kind === "stream") {
      const events = Array.isArray(p["events"]) ? (p["events"] as StreamEvent[]) : [];
      return { ...base, messageId: events[0]?.messageId ?? "message", events, recorded: true };
    }
    if (example.kind === "ai-sdk") {
      const trusted = Array.isArray(p["trustedTools"]) ? (p["trustedTools"] as string[]) : [];
      const ui = p["uiMessage"] as Parameters<typeof fromUIMessage>[0];
      const message = fromUIMessage(ui, { trustedTools: trusted });
      const tools: ToolNote[] = [];
      for (const part of ui.parts ?? []) {
        const type = (part as { type?: string }).type ?? "";
        const callId = (part as { toolCallId?: string }).toolCallId;
        if (!type.startsWith("tool-") || !callId) continue;
        const name = type.slice(5);
        const isTrusted = trusted.includes(name);
        tools.push(isTrusted ? { name, callId, trusted: true, groundedAt: `/tools/${callId}` } : { name, callId, trusted: false });
      }
      const descriptors = Array.isArray(p["descriptors"]) ? (p["descriptors"] as DataDescriptor[]) : undefined;
      return { ...base, messageId: message.id, events: eventsFromMessage(message, undefined), descriptors, tools };
    }
    const raw = p["message"];
    const input: NormalizedMessageInput =
      typeof raw === "string" ? { id: example.id, status: "complete", parts: [{ type: "text", id: "text", text: raw }] } : (raw as NormalizedMessageInput);
    if (!input || typeof input !== "object" || !Array.isArray(input.parts)) throw new Error("message must be a string or an object with parts");
    const mode = (p["mode"] as ParergonMode | undefined) ?? "auto";
    const descriptors = Array.isArray(p["descriptors"]) ? (p["descriptors"] as DataDescriptor[]) : undefined;
    return { ...base, messageId: input.id, events: eventsFromMessage(input, p["data"] as JsonValue | undefined), mode, descriptors };
  } catch (error) {
    return { ...base, messageId: "message", events: [], error: error instanceof Error ? error.message : String(error) };
  }
}

export function makeStore(registry: Registry, policy: Policy): EngineStore {
  return createEngineStore({ registry, policy, record: false });
}

export function surfacesOf(message: Message | undefined): Surface[] {
  const out: Surface[] = [];
  for (const part of message?.parts ?? []) if (part.type === "surface") out.push(part.surface);
  return out;
}

function wrote(event: StreamEvent): string[] {
  const paths = (ops: readonly DataPatchOp[] | undefined) => (ops ?? []).filter((o) => o.op !== "test").map((o) => o.path);
  switch (event.type) {
    case "message.start":
      return event.data !== undefined ? [""] : [];
    case "data.patch":
      return paths(event.ops);
    case "surface.patch":
      return paths(event.dataOps);
    default:
      return [];
  }
}

function diffNodes(before: Message | undefined, after: Message | undefined): NodeChange[] {
  const index = (m: Message | undefined) => {
    const map = new Map<string, string>();
    for (const s of surfacesOf(m)) for (const [id, node] of Object.entries(s.nodes)) map.set(`${s.id}\u0000${id}`, JSON.stringify(node));
    return map;
  };
  const a = index(before);
  const b = index(after);
  const out: NodeChange[] = [];
  for (const [key, value] of b) {
    const [surfaceId = "", nodeId = ""] = key.split("\u0000");
    const prev = a.get(key);
    if (prev === undefined) out.push({ surfaceId, nodeId, change: "added" });
    else if (prev !== value) out.push({ surfaceId, nodeId, change: "changed" });
  }
  for (const key of a.keys()) {
    if (b.has(key)) continue;
    const [surfaceId = "", nodeId = ""] = key.split("\u0000");
    out.push({ surfaceId, nodeId, change: "removed" });
  }
  return out;
}

/** Replays the whole trace once, recording what each event did. */
export function recordTrace(scenario: Scenario, registry: Registry, policy: Policy): Step[] {
  const store = makeStore(registry, policy);
  return scenario.events.map((event, index) => {
    const before = store.getMessage(scenario.messageId);
    const result = store.dispatch([event]);
    const after = store.getMessage(scenario.messageId);
    return {
      index,
      event,
      diagnostics: result.diagnostics,
      refused: result.diagnostics.some((d) => d.severity === "error"),
      wrote: wrote(event),
      nodes: diffNodes(before, after),
      message: after,
    };
  });
}

/** A store holding the state after the first `position` events. */
export function storeAt(scenario: Scenario, position: number, registry: Registry, policy: Policy): EngineStore {
  const store = makeStore(registry, policy);
  if (position > 0) store.dispatch(scenario.events.slice(0, position));
  return store;
}

export function related(a: string, b: string): boolean {
  return a === "" || b === "" || a === b || b.startsWith(a + "/") || a.startsWith(b + "/");
}

/** The last step at or before `position` that wrote data related to `pointer`. */
export function lastWriter(steps: readonly Step[], position: number, pointer: string): Step | undefined {
  for (let i = Math.min(position, steps.length) - 1; i >= 0; i--) {
    const step = steps[i]!;
    if (step.wrote.some((p) => related(p, pointer))) return step;
  }
  return undefined;
}

export interface Composition {
  readonly surface: Surface | undefined;
  readonly intent: Intent;
  readonly manifest: Manifest;
  readonly diagnostics: readonly Diagnostic[];
}

/** Automatic mode, as @parergon/react applies it: only when the message has no planned surface. */
export function compositionAt(scenario: Scenario, message: Message | undefined): Composition | undefined {
  if (!message || scenario.mode !== "auto" || !scenario.descriptors?.length) return undefined;
  if (message.parts.some((p) => p.type === "surface")) return undefined;
  const text = message.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n\n");
  return compose({ messageId: message.id, data: message.data, descriptors: scenario.descriptors, text, surfaceId: COMPOSED_SURFACE_ID });
}

/** What an event carries, without its envelope: the words themselves, or the JSON. */
export function payloadOf(event: StreamEvent): string {
  if (event.type === "text.delta") return event.delta.replace(/\s+/g, " ");
  const { v: _v, messageId: _m, streamId: _s, seq: _q, type, ...rest } = event;
  return Object.keys(rest).length ? JSON.stringify(rest) : type;
}

export function eventLabel(event: StreamEvent): string {
  switch (event.type) {
    case "text.delta":
      return `"${event.delta.replace(/\s+/g, " ").trim().slice(0, 48)}${event.delta.length > 48 ? "…" : ""}"`;
    case "surface.snapshot":
      return `surface ${event.surface.id} · ${Object.keys(event.surface.nodes).length} nodes`;
    case "surface.patch":
      return `surface ${event.surfaceId} · ${event.ops.length} ops`;
    case "data.patch":
      return event.ops.map((o) => `${o.op} ${o.path}`).join(", ");
    case "message.start":
      return event.data !== undefined ? "data attached" : "no data";
    case "message.end":
      return event.status === "error" ? `error${event.error ? `: ${event.error}` : ""}` : "complete";
  }
}

export type Track = "text" | "surface" | "data" | "life";
export function trackOf(event: StreamEvent): Track {
  if (event.type === "text.delta") return "text";
  if (event.type === "surface.snapshot" || event.type === "surface.patch") return "surface";
  if (event.type === "data.patch") return "data";
  return "life";
}

export interface RefusedSurface {
  readonly surfaceId: string;
  /** The event that was refused. */
  readonly at: number;
  /** The rejected spec, when the event carried a whole surface. */
  readonly surface: Surface | undefined;
  readonly diagnostics: readonly Diagnostic[];
}

/** Surfaces that were offered by an applied event and refused, and are not present in the message. */
export function refusedSurfaces(steps: readonly Step[], position: number, message: Message | undefined): RefusedSurface[] {
  const present = new Set(surfacesOf(message).map((s) => s.id));
  const out = new Map<string, RefusedSurface>();
  for (const step of steps.slice(0, position)) {
    if (!step.refused) continue;
    const e = step.event;
    const surfaceId = e.type === "surface.snapshot" ? e.surface.id : e.type === "surface.patch" ? e.surfaceId : undefined;
    if (surfaceId === undefined || present.has(surfaceId)) continue;
    out.set(surfaceId, { surfaceId, at: step.index, surface: e.type === "surface.snapshot" ? e.surface : undefined, diagnostics: step.diagnostics });
  }
  return [...out.values()];
}
