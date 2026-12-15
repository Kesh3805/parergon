/**
 * A thin, framework-neutral store around the pure reducer (ADR-007).
 * `subscribe` / `getSnapshot` match React's useSyncExternalStore contract.
 */
import { diag, type Diagnostic } from "../protocol/diagnostics.js";
import { checkJsonValue, isValidId } from "../protocol/guards.js";
import { resolveLimits, type Limits, type Policy } from "../protocol/limits.js";
import type { DataAnnotations, JsonValue, Message } from "../protocol/types.js";
import type { Registry } from "../registry/registry.js";
import { computeFrame, isFrameCurrent, type Frame, type FrameContext } from "./frame.js";
import {
  initialEngineState,
  reduce,
  reduceHost,
  type EngineConfig,
  type EngineState,
  type HostOp,
  type ReduceResult,
  type RemovedNodes,
  type SurfaceRevision,
} from "./reducer.js";

export type LogEntry = { readonly kind: "event"; readonly event: unknown } | { readonly kind: "host"; readonly host: HostOp };

export interface StoreOptions {
  readonly registry?: Registry;
  readonly policy?: Policy;
  readonly limits?: Partial<Limits>;
  readonly onDiagnostic?: (diagnostic: Diagnostic) => void;
  /** Keep a replay log of every input (events and host operations). Default true. */
  readonly record?: boolean;
}

export interface DispatchResult {
  readonly diagnostics: readonly Diagnostic[];
  readonly removed: readonly RemovedNodes[];
}

export interface EngineStore {
  getSnapshot(): EngineState;
  /** Increments on every change, including local state: a cheap useSyncExternalStore snapshot. */
  getVersion(): number;
  subscribe(listener: () => void): () => void;
  getMessage(messageId: string): Message | undefined;
  getFrame(messageId: string, surfaceId: string): Frame | undefined;
  /** Apply one or more untrusted stream events. Listeners are notified once. */
  dispatch(events: unknown | readonly unknown[]): DispatchResult;
  /** Host: replace a message from a trusted snapshot (non-streaming input). */
  setMessage(message: unknown): DispatchResult;
  /** Host: replace message data and annotations. */
  setData(messageId: string, data: JsonValue | undefined, annotations?: DataAnnotations): DispatchResult;
  /** Host: revise a surface, including after message end (ADR-011). */
  revise(messageId: string, revision: SurfaceRevision): DispatchResult;
  /** Host: recover from resync-required with an authoritative snapshot and stream cursors (R10). */
  resync(message: unknown, nextSeq: { readonly [streamId: string]: number }): DispatchResult;
  remove(messageId: string): DispatchResult;
  /** Set surface-local interaction state (filters, sliders, selections). Resets when the message is replaced or removed. */
  setLocalState(messageId: string, surfaceId: string, key: string, value: JsonValue | undefined): DispatchResult;
  getLocalState(messageId: string, surfaceId: string): { readonly [key: string]: unknown };
  getLog(): readonly LogEntry[];
  readonly config: EngineConfig;
}

const NO_STATE: { readonly [key: string]: unknown } = Object.freeze({});

export function createEngineStore(options: StoreOptions = {}): EngineStore {
  const config: EngineConfig = { limits: resolveLimits(options.limits), registry: options.registry, policy: options.policy };
  const record = options.record ?? true;
  const listeners = new Set<() => void>();
  const log: LogEntry[] = [];
  const frames = new Map<string, Frame>();
  const local = new Map<string, { values: { readonly [key: string]: unknown }; version: number }>();
  const clearLocal = (messageId: string): void => {
    for (const key of [...local.keys()]) if (key.startsWith(`${messageId}\u0000`)) local.delete(key);
  };
  let state: EngineState = initialEngineState;
  let version = 0;
  const notify = (): void => {
    version += 1;
    for (const listener of [...listeners]) listener();
  };

  const commit = (results: readonly ReduceResult[], before: EngineState): DispatchResult => {
    const diagnostics: Diagnostic[] = [];
    const removed: RemovedNodes[] = [];
    for (const r of results) {
      diagnostics.push(...r.diagnostics);
      removed.push(...r.removed);
    }
    if (options.onDiagnostic) for (const d of diagnostics) options.onDiagnostic(d);
    if (state !== before) notify();
    return { diagnostics, removed };
  };

  const host = (op: HostOp): DispatchResult => {
    if (record) log.push({ kind: "host", host: op });
    const before = state;
    const result = reduceHost(state, op, config);
    state = result.state;
    return commit([result], before);
  };

  return {
    config,
    getSnapshot: () => state,
    getVersion: () => version,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getMessage: (messageId) => state.messages[messageId]?.message,
    getFrame(messageId, surfaceId) {
      const message = state.messages[messageId]?.message;
      const part = message?.parts.find((p) => p.type === "surface" && p.id === surfaceId);
      if (!message || !part || part.type !== "surface") return undefined;
      const key = `${messageId}\u0000${surfaceId}`;
      const cached = frames.get(key);
      const ls = local.get(key);
      const context: FrameContext = { ...config, state: ls?.values ?? NO_STATE, stateVersion: ls?.version ?? 0 };
      if (cached && isFrameCurrent(cached, message, part.surface, context)) return cached;
      const frame = computeFrame(message, part.surface, context, cached);
      frames.set(key, frame);
      return frame;
    },
    dispatch(events) {
      const list = Array.isArray(events) ? events : [events];
      const before = state;
      const results: ReduceResult[] = [];
      for (const event of list) {
        if (record) log.push({ kind: "event", event });
        const result = reduce(state, event, config);
        state = result.state;
        results.push(result);
      }
      return commit(results, before);
    },
    setMessage(message) {
      const id = (message as { id?: unknown } | null)?.id;
      if (typeof id === "string") clearLocal(id);
      return host({ op: "setMessage", message });
    },
    setLocalState(messageId, surfaceId, key, value) {
      if (!isValidId(key, config.limits) || (value !== undefined && checkJsonValue(value, config.limits) !== undefined)) {
        const d = diag("host.invalid", "error", "Invalid local state key or value", { messageId, surfaceId });
        options.onDiagnostic?.(d);
        return { diagnostics: [d], removed: [] };
      }
      const k = `${messageId}\u0000${surfaceId}`;
      const prev = local.get(k);
      const values = { ...(prev?.values ?? {}) };
      if (value === undefined) delete values[key];
      else Object.defineProperty(values, key, { value, enumerable: true, writable: true, configurable: true });
      local.set(k, { values, version: (prev?.version ?? 0) + 1 });
      notify();
      return { diagnostics: [], removed: [] };
    },
    getLocalState: (messageId, surfaceId) => local.get(`${messageId}\u0000${surfaceId}`)?.values ?? NO_STATE,
    setData: (messageId, data, annotations) => host(annotations ? { op: "setData", messageId, data, annotations } : { op: "setData", messageId, data }),
    revise: (messageId, revision) => host({ op: "revise", messageId, revision }),
    resync: (message, nextSeq) => host({ op: "resync", message, nextSeq }),
    remove(messageId) {
      for (const key of [...frames.keys()]) if (key.startsWith(`${messageId}\u0000`)) frames.delete(key);
      clearLocal(messageId);
      return host({ op: "remove", messageId });
    },
    getLog: () => log.slice(),
  };
}

/** Rebuilds state from a replay log with the same registry, policy and limits (S10). */
export function replay(log: readonly LogEntry[], options: Omit<StoreOptions, "record"> = {}): EngineStore {
  const store = createEngineStore({ ...options, record: true });
  for (const entry of log) {
    if (entry.kind === "event") store.dispatch(entry.event);
    else {
      const op = entry.host;
      switch (op.op) {
        case "setMessage":
          store.setMessage(op.message);
          break;
        case "setData":
          store.setData(op.messageId, op.data, op.annotations);
          break;
        case "revise":
          store.revise(op.messageId, op.revision);
          break;
        case "resync":
          store.resync(op.message, op.nextSeq);
          break;
        case "remove":
          store.remove(op.messageId);
          break;
      }
    }
  }
  return store;
}
