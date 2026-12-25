/**
 * Parergon Presentation Protocol (PPP), version 1: normalized types.
 *
 * Versioned independently of upstream wire formats (A2UI, AG-UI, AI SDK).
 * Adapters project those formats onto these types.
 */

export const PROTOCOL_VERSION = 1 as const;

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/**
 * A reference to a value in message data, as an RFC 6901 JSON Pointer, optionally transformed by
 * an allowlisted, bounded operator pipeline (never evaluated code).
 */
export interface Binding {
  readonly path: string;
  readonly pipe?: readonly PipeOp[];
}

/** A reference to surface-local interaction state, written by controls that declare `stateKey`. */
export interface StateRef {
  readonly state: string;
}

/** Filter operands are literals or local-state references. */
export type Operand = JsonPrimitive | StateRef;

export type PipeOp =
  | { readonly filter: { readonly field: string; readonly eq?: Operand; readonly ne?: Operand; readonly gte?: Operand; readonly lte?: Operand; readonly in?: readonly JsonPrimitive[] } }
  | { readonly sort: { readonly field: string; readonly dir?: "asc" | "desc" } }
  | { readonly limit: number }
  | { readonly select: readonly string[] }
  | { readonly sum: string }
  | { readonly avg: string }
  | { readonly min: string }
  | { readonly max: string }
  | { readonly count: true };

/** A reference to a host-registered action. Never a URL or a callback. */
export interface ActionRef {
  readonly action: string;
  readonly payload?: { readonly [key: string]: unknown };
}

export interface ComponentNode {
  readonly id: string;
  readonly type: string;
  readonly props: { readonly [key: string]: unknown };
  readonly children?: readonly string[];
}

/** A flat adjacency-list component graph. The reachable part is always a strict tree. */
export interface Surface {
  readonly id: string;
  readonly revision: number;
  readonly rootId: string;
  readonly nodes: { readonly [id: string]: ComponentNode };
}

export interface TextPart {
  readonly type: "text";
  readonly id: string;
  readonly text: string;
  /** Drawn as it is written, and not read as Markdown: for words that hold names from data, which may look like a link. */
  readonly plain?: true;
}

export interface SurfacePart {
  readonly type: "surface";
  readonly id: string;
  readonly surface: Surface;
}

export interface ToolPart {
  readonly type: "tool";
  readonly id: string;
  readonly toolName: string;
  readonly state: "pending" | "complete" | "error";
  /** Where the tool's trusted output lives in message data, if the host opted it in. */
  readonly dataPath?: string;
  readonly errorText?: string;
}

export type Part = TextPart | SurfacePart | ToolPart;

/** PRD §10 message status. */
export type MessageStatus = "streaming" | "complete" | "error";

/** Transport sub-state, kept separate so the PRD's three statuses stay intact (PC-5). */
export type StreamState = "live" | "buffering" | "resync-required" | "ended";

/** Host annotations for value states that data alone cannot express (ADR-009). */
export type DataAnnotations = { readonly [pointer: string]: "loading" | "suppressed" };

export interface Message {
  readonly id: string;
  readonly parts: readonly Part[];
  readonly status: MessageStatus;
  readonly stream: StreamState;
  readonly data: JsonValue | undefined;
  readonly dataRevision: number;
  readonly annotations: DataAnnotations;
  readonly error?: string;
  /**
   * Surfaces that were refused and never replaced by a valid one, and where each would have stood
   * (an index into `parts`). A renderer uses it to say something is missing; the reasons are diagnostics.
   */
  readonly refused?: readonly RefusedPart[];
}

export interface RefusedPart {
  readonly id: string;
  readonly at: number;
}

/** RFC 6902 subset used for data (ADR-006). `move` and `copy` are excluded. */
export type DataPatchOp =
  | { readonly op: "add"; readonly path: string; readonly value: JsonValue }
  | { readonly op: "replace"; readonly path: string; readonly value: JsonValue }
  | { readonly op: "remove"; readonly path: string }
  | { readonly op: "test"; readonly path: string; readonly value: JsonValue };

/** Typed surface operations (ADR-006). */
export type SurfaceOp =
  | { readonly op: "upsert"; readonly node: ComponentNode }
  | { readonly op: "remove"; readonly id: string }
  | { readonly op: "setRoot"; readonly id: string };

export interface EventEnvelope {
  readonly v: typeof PROTOCOL_VERSION;
  readonly messageId: string;
  readonly streamId: string;
  /** Monotonic per (messageId, streamId), starting at 0. */
  readonly seq: number;
}

export interface MessageStartEvent extends EventEnvelope {
  readonly type: "message.start";
  readonly data?: JsonValue;
  readonly annotations?: DataAnnotations;
}

export interface TextDeltaEvent extends EventEnvelope {
  readonly type: "text.delta";
  readonly partId: string;
  readonly delta: string;
}

export interface SurfaceSnapshotEvent extends EventEnvelope {
  readonly type: "surface.snapshot";
  readonly surface: Surface;
}

export interface SurfacePatchEvent extends EventEnvelope {
  readonly type: "surface.patch";
  readonly surfaceId: string;
  /** Compare-and-swap: must equal the surface's current revision. */
  readonly baseRevision: number;
  readonly ops: readonly SurfaceOp[];
  /** Applied atomically with `ops` (ADR-015). */
  readonly dataOps?: readonly DataPatchOp[];
}

export interface DataPatchEvent extends EventEnvelope {
  readonly type: "data.patch";
  readonly ops: readonly DataPatchOp[];
  readonly baseDataRevision?: number;
}

export interface MessageEndEvent extends EventEnvelope {
  readonly type: "message.end";
  readonly status?: "complete" | "error";
  readonly error?: string;
}

export type StreamEvent =
  | MessageStartEvent
  | TextDeltaEvent
  | SurfaceSnapshotEvent
  | SurfacePatchEvent
  | DataPatchEvent
  | MessageEndEvent;

export type StreamEventType = StreamEvent["type"];
