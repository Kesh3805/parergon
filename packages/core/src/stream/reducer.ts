/**
 * The streaming reducer: a pure function (state, event, config) → result (ADR-007).
 * No clocks, randomness or I/O. Implements invariants S1–S13 (see the genesis report).
 */
import { canonicalEqual } from "../json/canonical.js";
import { structuralEqual } from "../json/equal.js";
import { applyDataPatch } from "../json/patch.js";
import { diag, type Diagnostic } from "../protocol/diagnostics.js";
import { hasOwn, isValidId, parseEvent } from "../protocol/guards.js";
import { put } from "../json/put.js";
import type { Limits, Policy } from "../protocol/limits.js";
import type {
  ComponentNode,
  DataAnnotations,
  DataPatchOp,
  JsonValue,
  Message,
  Part,
  StreamEvent,
  Surface,
  SurfaceOp,
  SurfacePart,
} from "../protocol/types.js";
import type { Registry } from "../registry/registry.js";
import { validateSurface, withoutNodes, type ValidationContext } from "../validate/surface.js";
import { emptyMessage, normalizeMessage } from "./message.js";

export interface EngineConfig {
  readonly limits: Limits;
  readonly registry?: Registry | undefined;
  readonly policy?: Policy | undefined;
}

export interface StreamCursor {
  /** Next expected seq. */
  readonly next: number;
  /** Out-of-order events waiting for the gap to close, keyed by seq. */
  readonly buffer: { readonly [seq: string]: StreamEvent };
  /** The most recently applied events, ascending and contiguous by seq (ADR-010). */
  readonly window: readonly StreamEvent[];
}

export interface MessageEntry {
  readonly message: Message;
  readonly cursors: { readonly [streamId: string]: StreamCursor };
}

export interface EngineState {
  readonly messages: { readonly [messageId: string]: MessageEntry };
  /** Message ids in first-seen order. */
  readonly order: readonly string[];
}

export interface RemovedNodes {
  readonly messageId: string;
  readonly surfaceId: string;
  readonly nodeIds: readonly string[];
}

export interface ReduceResult {
  readonly state: EngineState;
  readonly diagnostics: readonly Diagnostic[];
  /** Nodes whose local state must be released (S11). */
  readonly removed: readonly RemovedNodes[];
}

export const initialEngineState: EngineState = Object.freeze({ messages: Object.freeze({}), order: Object.freeze([]) });

const EMPTY_CURSOR: StreamCursor = Object.freeze({ next: 0, buffer: Object.freeze({}), window: Object.freeze([]) });

/** Outcome of applying one in-order event to one message. */
interface Applied {
  readonly message: Message;
  readonly diagnostics: Diagnostic[];
  readonly removed: RemovedNodes[];
}

function setOwn<T>(record: { readonly [key: string]: T }, key: string, value: T): { [key: string]: T } {
  const copy: { [key: string]: T } = { ...record };
  put(copy, key, value);
  return copy;
}

function vctx(config: EngineConfig, message: Message, allowStaged: boolean): ValidationContext {
  return { limits: config.limits, registry: config.registry, policy: config.policy, allowStaged, messageId: message.id };
}

function findPart(message: Message, id: string): number {
  return message.parts.findIndex((p) => p.id === id);
}

function replacePart(message: Message, index: number, part: Part): readonly Part[] {
  const parts = message.parts.slice();
  if (index < 0) parts.push(part);
  else parts[index] = part;
  return parts;
}

function removedBetween(before: Surface, after: Surface): string[] {
  return Object.keys(before.nodes)
    .filter((id) => !hasOwn(after.nodes, id))
    .sort();
}

export interface SurfaceRevision {
  readonly surfaceId: string;
  readonly baseRevision: number;
  readonly ops: readonly SurfaceOp[];
  readonly dataOps?: readonly DataPatchOp[] | undefined;
}

/** Shared by `surface.patch` events and host `revise()` (ADR-011, ADR-015). Atomic: all or nothing. */
export function applySurfaceRevision(message: Message, patch: SurfaceRevision, config: EngineConfig, allowStaged: boolean, at: { streamId?: string; seq?: number } = {}): Applied {
  const ctx = { messageId: message.id, surfaceId: patch.surfaceId, ...at };
  const reject = (d: Diagnostic): Applied => ({ message, diagnostics: [d], removed: [] });
  const index = findPart(message, patch.surfaceId);
  const part = message.parts[index];
  if (!part || part.type !== "surface") return reject(diag("surface.unknown", "error", "Patch targets an unknown surface", ctx));
  const current = part.surface;
  if (patch.baseRevision !== current.revision) {
    return reject(diag("surface.stale-revision", "error", `baseRevision ${patch.baseRevision} does not match current revision ${current.revision}`, ctx));
  }

  const nodes: Record<string, ComponentNode> = { ...current.nodes };
  let rootId = current.rootId;
  const changed = new Set<string>();
  const explicitlyRemoved: string[] = [];
  for (const op of patch.ops) {
    if (op.op === "upsert") {
      if (!isValidId(op.node.id, config.limits)) return reject(diag("node.invalid", "error", "Invalid node id in upsert", ctx));
      put(nodes, op.node.id, op.node);
      changed.add(op.node.id);
    } else if (op.op === "remove") {
      if (!hasOwn(nodes, op.id)) return reject(diag("node.invalid", "error", `Cannot remove unknown node "${op.id}"`, ctx));
      delete nodes[op.id];
      changed.delete(op.id);
      explicitlyRemoved.push(op.id);
    } else {
      rootId = op.id;
    }
  }

  let data = message.data;
  let dataRevision = message.dataRevision;
  const moved = new Set<DataPatchOp>();
  if (patch.dataOps && patch.dataOps.length > 0) {
    const result = applyDataPatch(data, patch.dataOps, config.limits, moved);
    if (!result.ok) return reject(diag("data.patch-failed", "error", `dataOps[${result.index}] failed: ${result.reason}`, ctx));
    data = result.value;
    dataRevision += 1;
  }

  const next: Surface = { id: current.id, revision: current.revision + 1, rootId, nodes };
  const validation = validateSurface(next, vctx(config, message, allowStaged), changed);
  if (!validation.ok) {
    return { message, diagnostics: [diag("surface.invalid", "error", "Patch rejected; surface unchanged", ctx), ...validation.diagnostics], removed: [] };
  }
  let committed = next;
  const diagnostics = [...validation.diagnostics];
  if (!allowStaged && validation.orphans.length > 0) {
    committed = withoutNodes(next, validation.orphans);
    diagnostics.push(diag("surface.orphan-removed", "warning", `${validation.orphans.length} unreachable node(s) removed`, ctx));
  }
  const removedIds = removedBetween(current, committed);
  const updated: Message = {
    ...message,
    parts: replacePart(message, index, { type: "surface", id: current.id, surface: committed }),
    data,
    dataRevision,
  };
  return { message: settleLoading(updated, patch.dataOps, moved), diagnostics, removed: removedIds.length > 0 ? [{ messageId: message.id, surfaceId: current.id, nodeIds: removedIds }] : [] };
}

function withRefused(message: Message, id: string): Message {
  const refused = message.refused ?? [];
  // One mark per place is enough to say something is missing, and keeps a hostile stream from growing the list.
  if (refused.some((r) => r.id === id || r.at === message.parts.length)) return message;
  return { ...message, refused: [...refused, { id, at: message.parts.length }] };
}

/** A valid surface arrived after all. */
function withoutRefused(message: Message, id: string): Message {
  if (!message.refused?.some((r) => r.id === id)) return message;
  return { ...message, refused: message.refused.filter((r) => r.id !== id) };
}

function applyOrdered(message: Message, event: StreamEvent, config: EngineConfig): Applied {
  const at = { messageId: message.id, streamId: event.streamId, seq: event.seq };
  const reject = (d: Diagnostic): Applied => ({ message, diagnostics: [d], removed: [] });

  switch (event.type) {
    case "message.start": {
      // Only a stream's first event may start it. Later, it could swap data and annotations wholesale.
      if (event.seq !== 0) return reject(diag("event.invalid", "error", "message.start must be a stream's first event", at));
      let updated: Message = message;
      if (hasOwn(event, "data")) updated = { ...updated, data: event.data, dataRevision: updated.dataRevision + 1 };
      if (event.annotations) {
        // A stream may add annotations but never lift a suppression that is already in place.
        const suppressed = Object.entries(message.annotations ?? {}).filter(([, state]) => state === "suppressed");
        updated = { ...updated, annotations: { ...event.annotations, ...Object.fromEntries(suppressed) } };
      }
      return { message: updated, diagnostics: [], removed: [] };
    }

    case "text.delta": {
      const index = findPart(message, event.partId);
      const existing = message.parts[index];
      if (existing && existing.type !== "text") return reject(diag("event.invalid", "error", "partId refers to a non-text part", at));
      let total = event.delta.length;
      for (const p of message.parts) if (p.type === "text") total += p.text.length;
      if (total > config.limits.maxTextLength) return reject(diag("text.too-long", "error", "Message text exceeds maxTextLength", at));
      if (event.delta.length === 0) return { message, diagnostics: [], removed: [] };
      const text = (existing?.type === "text" ? existing.text : "") + event.delta;
      return { message: { ...message, parts: replacePart(message, index, { type: "text", id: event.partId, text }) }, diagnostics: [], removed: [] };
    }

    case "surface.snapshot": {
      const surface = event.surface;
      const ctx = { ...at, surfaceId: surface.id };
      const index = findPart(message, surface.id);
      const existing = message.parts[index];
      if (existing && existing.type !== "surface") return reject(diag("event.invalid", "error", "Surface id collides with a non-surface part", ctx));
      if (existing && surface.revision <= existing.surface.revision) {
        return reject(diag("surface.stale-revision", "error", `Snapshot revision ${surface.revision} is not newer than ${existing.surface.revision}`, ctx));
      }
      if (!existing && message.parts.filter((p) => p.type === "surface").length >= config.limits.maxSurfacesPerMessage) {
        return reject(diag("surface.too-many", "error", "Too many surfaces in message", ctx));
      }
      const validation = validateSurface(surface, vctx(config, message, true));
      if (!validation.ok) {
        return { message: existing ? message : withRefused(message, surface.id), diagnostics: [diag("surface.invalid", "error", "Snapshot rejected", ctx), ...validation.diagnostics], removed: [] };
      }
      const removed = existing ? removedBetween(existing.surface, surface) : [];
      const part: SurfacePart = { type: "surface", id: surface.id, surface };
      return {
        message: { ...withoutRefused(message, surface.id), parts: replacePart(message, index, part) },
        diagnostics: [...validation.diagnostics],
        removed: removed.length > 0 ? [{ messageId: message.id, surfaceId: surface.id, nodeIds: removed }] : [],
      };
    }

    case "surface.patch":
      return applySurfaceRevision(message, event, config, true, { streamId: event.streamId, seq: event.seq });

    case "data.patch": {
      if (event.baseDataRevision !== undefined && event.baseDataRevision !== message.dataRevision) {
        return reject(diag("data.stale-revision", "error", `baseDataRevision ${event.baseDataRevision} does not match ${message.dataRevision}`, at));
      }
      const moved = new Set<DataPatchOp>();
      const result = applyDataPatch(message.data, event.ops, config.limits, moved);
      if (!result.ok) return reject(diag("data.patch-failed", "error", `ops[${result.index}] failed: ${result.reason}`, at));
      return { message: settleLoading({ ...message, data: result.value, dataRevision: message.dataRevision + 1 }, event.ops, moved), diagnostics: [], removed: [] };
    }

    case "message.end":
      return finalize(message, event.status ?? "complete", event.error, config);
  }
}

const related = (a: string, b: string): boolean => a === b || a === "" || b === "" || b.startsWith(a + "/") || a.startsWith(b + "/");

/**
 * Keeps annotations true to data that changed. Both kinds move with their item when items before it
 * are added to or removed from its array, and go when the item goes. "loading" describes a value that
 * has not arrived: an op at, above or below its pointer clears it. "suppressed" is a policy decision,
 * so nothing written to its place clears it, nor does taking an item out and putting one back in one patch.
 */
export function settleLoading(message: Message, ops: readonly DataPatchOp[] | undefined, moved?: ReadonlySet<DataPatchOp>): Message {
  const annotations = message.annotations;
  if (!annotations || !ops) return message;
  let next = Object.entries(annotations);
  const gone: typeof next = [];
  for (const op of ops) {
    if (op.op === "test") continue;
    const list = op.path.slice(0, op.path.lastIndexOf("/") + 1);
    const index = Number(op.path.slice(list.length));
    next = next.flatMap(([pointer, state]): typeof next => {
      if (moved?.has(op) && pointer.startsWith(list)) {
        const [item, ...below] = pointer.slice(list.length).split("/");
        const at = Number(item);
        if (op.op === "remove" && at === index) {
          if (state === "suppressed") gone.push([pointer, state]);
          return [];
        }
        if (op.op === "remove" ? at > index : at >= index) return [[[list + (at + (op.op === "remove" ? -1 : 1)), ...below].join("/"), state]];
      }
      return state === "loading" && related(pointer, op.path) ? [] : [[pointer, state]];
    });
    if (op.op === "add") next.push(...gone.filter(([pointer]) => related(op.path, pointer) && !next.some(([p]) => p === pointer)));
  }
  const settled = Object.fromEntries(next);
  return structuralEqual(settled, annotations) ? message : { ...message, annotations: settled };
}

/** Ends a message: status set, stream closed, staged orphans garbage-collected (ADR-005). */
function finalize(message: Message, status: "complete" | "error", error: string | undefined, config: EngineConfig): Applied {
  const diagnostics: Diagnostic[] = [];
  const removed: RemovedNodes[] = [];
  const parts = message.parts.map((part) => {
    if (part.type !== "surface") return part;
    const validation = validateSurface(part.surface, vctx(config, message, false));
    if (!validation.ok || validation.orphans.length === 0) return part;
    diagnostics.push(diag("surface.orphan-removed", "warning", `${validation.orphans.length} unattached node(s) removed at message end`, { messageId: message.id, surfaceId: part.id }));
    removed.push({ messageId: message.id, surfaceId: part.id, nodeIds: validation.orphans });
    return { ...part, surface: withoutNodes(part.surface, validation.orphans) };
  });
  // Nothing more will arrive once a message ends: values still marked "loading" resolve from data
  // as present, null or missing. "suppressed" annotations are kept.
  const annotations = message.annotations ? Object.fromEntries(Object.entries(message.annotations).filter(([, state]) => state !== "loading")) : undefined;
  const ended: Message = { ...message, parts, status, stream: "ended", ...(annotations ? { annotations } : {}), ...(error !== undefined ? { error } : {}) };
  return { message: ended, diagnostics, removed };
}

function bufferedCount(entry: MessageEntry): number {
  let n = 0;
  for (const id of Object.keys(entry.cursors)) n += Object.keys(entry.cursors[id]!.buffer).length;
  return n;
}

function settleStreamState(entry: MessageEntry): MessageEntry {
  const m = entry.message;
  if (m.stream === "ended" || m.stream === "resync-required") return entry;
  const desired = bufferedCount(entry) > 0 ? "buffering" : "live";
  return desired === m.stream ? entry : { ...entry, message: { ...m, stream: desired } };
}

function withEntry(state: EngineState, id: string, entry: MessageEntry): EngineState {
  const isNew = !hasOwn(state.messages, id);
  return { messages: setOwn(state.messages, id, entry), order: isNew ? [...state.order, id] : state.order };
}

/** False for one nested too deeply to compare: it was not checked beyond the fields we know. */
function sameEvent(a: StreamEvent, b: StreamEvent): boolean {
  try {
    return canonicalEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * Applies one untrusted event. Returns the same `state` reference when nothing changed (S2).
 */
export function reduce(state: EngineState, input: unknown, config: EngineConfig): ReduceResult {
  const parsed = parseEvent(input, config.limits);
  if (!parsed.ok) return { state, diagnostics: [diag("event.invalid", "error", `Event rejected: ${parsed.reason}`)], removed: [] };
  const event = parsed.value;
  const at = { messageId: event.messageId, streamId: event.streamId, seq: event.seq };

  const existing = entryOf(state, event.messageId);
  let entry: MessageEntry = existing ?? { message: emptyMessage(event.messageId), cursors: {} };
  const cursor = (hasOwn(entry.cursors, event.streamId) ? entry.cursors[event.streamId] : undefined) ?? EMPTY_CURSOR;

  // Already applied: duplicate or conflict (S2, S3).
  if (event.seq < cursor.next) {
    const first = cursor.window[0];
    const applied = first ? cursor.window[event.seq - first.seq] : undefined;
    if (applied && applied.seq === event.seq) {
      return sameEvent(applied, event)
        ? { state, diagnostics: [diag("stream.duplicate", "info", "Duplicate event ignored", at)], removed: [] }
        : { state, diagnostics: [diag("stream.duplicate-conflict", "error", "Event re-delivered with a different payload", at)], removed: [] };
    }
    return { state, diagnostics: [diag("stream.stale-event", "info", "Event older than the dedupe window ignored", at)], removed: [] };
  }

  // Already buffered.
  const buffered = cursor.buffer[String(event.seq)];
  if (buffered) {
    return sameEvent(buffered, event)
      ? { state, diagnostics: [diag("stream.duplicate", "info", "Duplicate buffered event ignored", at)], removed: [] }
      : { state, diagnostics: [diag("stream.duplicate-conflict", "error", "Buffered event re-delivered with a different payload", at)], removed: [] };
  }

  if (entry.message.stream === "ended") return { state, diagnostics: [diag("stream.after-end", "error", "Event after message end rejected", at)], removed: [] };
  if (entry.message.stream === "resync-required") {
    return { state, diagnostics: [diag("stream.resync-required", "warning", "Stream awaiting resync; event dropped", at)], removed: [] };
  }

  // Gap: buffer within bounds (S4).
  if (event.seq > cursor.next) {
    if (bufferedCount(entry) >= config.limits.maxBufferedEvents) {
      const cleared: Record<string, StreamCursor> = {};
      for (const id of Object.keys(entry.cursors)) put(cleared, id, { ...entry.cursors[id]!, buffer: {} });
      entry = { message: { ...entry.message, stream: "resync-required" }, cursors: cleared };
      return { state: withEntry(state, event.messageId, entry), diagnostics: [diag("stream.buffer-overflow", "error", "Gap buffer overflow; resync required", at)], removed: [] };
    }
    const nextCursor: StreamCursor = { ...cursor, buffer: setOwn(cursor.buffer, String(event.seq), event) };
    entry = settleStreamState({ ...entry, cursors: setOwn(entry.cursors, event.streamId, nextCursor) });
    return { state: withEntry(state, event.messageId, entry), diagnostics: [], removed: [] };
  }

  // In order: apply, then drain the buffer (S1).
  const diagnostics: Diagnostic[] = [];
  const removed: RemovedNodes[] = [];
  let message = entry.message;
  let current: StreamCursor = cursor;
  let pending: StreamEvent | undefined = event;
  while (pending) {
    if (message.stream === "ended") {
      diagnostics.push(diag("stream.after-end", "error", "Buffered event after message end dropped", { messageId: pending.messageId, streamId: pending.streamId, seq: pending.seq }));
    } else {
      const result = applyOrdered(message, pending, config);
      message = result.message;
      diagnostics.push(...result.diagnostics);
      removed.push(...result.removed);
    }
    const window = [...current.window, pending];
    if (window.length > config.limits.dedupeWindow) window.splice(0, window.length - config.limits.dedupeWindow);
    const nextSeq = current.next + 1;
    const key = String(nextSeq);
    const following: StreamEvent | undefined = current.buffer[key];
    let buffer = current.buffer;
    if (following) {
      const copy = { ...buffer };
      delete copy[key];
      buffer = copy;
    }
    current = { next: nextSeq, buffer, window };
    pending = following;
  }
  if (message.stream === "ended" && Object.keys(current.buffer).length > 0) current = { ...current, buffer: {} };
  entry = settleStreamState({ message, cursors: setOwn(entry.cursors, event.streamId, current) });
  return { state: withEntry(state, event.messageId, entry), diagnostics, removed };
}

// ---------------------------------------------------------------------------
// Host operations (trusted caller). Recorded in the replay log by the store (R9).

export type HostOp =
  | { readonly op: "setMessage"; readonly message: unknown }
  | { readonly op: "setData"; readonly messageId: string; readonly data: JsonValue | undefined; readonly annotations?: DataAnnotations }
  | { readonly op: "revise"; readonly messageId: string; readonly revision: SurfaceRevision }
  | { readonly op: "resync"; readonly message: unknown; readonly nextSeq: { readonly [streamId: string]: number } }
  | { readonly op: "remove"; readonly messageId: string };

/** A message by its id, and never what every object has: an id may be "toString". */
const entryOf = (state: EngineState, id: string) => (hasOwn(state.messages, id) ? state.messages[id] : undefined);

export function reduceHost(state: EngineState, host: HostOp, config: EngineConfig): ReduceResult {
  switch (host.op) {
    case "setMessage":
    case "resync": {
      const result = normalizeMessage(host.message, { limits: config.limits, registry: config.registry, policy: config.policy });
      if (!result.ok) return { state, diagnostics: result.diagnostics, removed: [] };
      const previous = entryOf(state, result.message.id);
      const removed: RemovedNodes[] = [];
      if (previous) {
        for (const part of previous.message.parts) {
          if (part.type !== "surface") continue;
          const next = result.message.parts.find((p): p is SurfacePart => p.type === "surface" && p.id === part.id);
          const ids = next ? removedBetween(part.surface, next.surface) : Object.keys(part.surface.nodes).sort();
          if (ids.length > 0) removed.push({ messageId: result.message.id, surfaceId: part.id, nodeIds: ids });
        }
      }
      const cursors: Record<string, StreamCursor> = {};
      if (host.op === "resync") {
        for (const streamId of Object.keys(host.nextSeq).sort()) {
          const next = host.nextSeq[streamId]!;
          if (!isValidId(streamId, config.limits) || !Number.isSafeInteger(next) || next < 0) {
            return { state, diagnostics: [diag("host.invalid", "error", "Invalid resync cursor", { messageId: result.message.id })], removed: [] };
          }
          put(cursors, streamId, { next, buffer: {}, window: [] });
        }
      }
      return { state: withEntry(state, result.message.id, { message: result.message, cursors }), diagnostics: result.diagnostics, removed };
    }
    case "setData": {
      const entry = entryOf(state, host.messageId);
      if (!entry) return { state, diagnostics: [diag("host.invalid", "error", "Unknown message", { messageId: host.messageId })], removed: [] };
      const message: Message = {
        ...entry.message,
        data: host.data,
        dataRevision: entry.message.dataRevision + 1,
        annotations: host.annotations ?? entry.message.annotations,
      };
      return { state: withEntry(state, host.messageId, { ...entry, message }), diagnostics: [], removed: [] };
    }
    case "revise": {
      const entry = entryOf(state, host.messageId);
      if (!entry) return { state, diagnostics: [diag("host.invalid", "error", "Unknown message", { messageId: host.messageId })], removed: [] };
      const allowStaged = entry.message.stream !== "ended";
      const result = applySurfaceRevision(entry.message, host.revision, config, allowStaged);
      if (result.message === entry.message) return { state, diagnostics: result.diagnostics, removed: [] };
      return { state: withEntry(state, host.messageId, { ...entry, message: result.message }), diagnostics: result.diagnostics, removed: result.removed };
    }
    case "remove": {
      const entry = entryOf(state, host.messageId);
      if (!entry) return { state, diagnostics: [], removed: [] };
      const messages = { ...state.messages };
      delete messages[host.messageId];
      const removed = entry.message.parts
        .filter((p): p is SurfacePart => p.type === "surface")
        .map((p) => ({ messageId: host.messageId, surfaceId: p.id, nodeIds: Object.keys(p.surface.nodes).sort() }));
      return { state: { messages, order: state.order.filter((id) => id !== host.messageId) }, diagnostics: [], removed };
    }
  }
}
