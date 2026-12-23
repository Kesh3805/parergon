import { computeFrame, type Diagnostic, type EngineStore, type Frame, type Message, type Registry } from "@parergon/core";
import type { Example } from "./examples.js";
import { COMPOSED_SURFACE_ID, surfacesOf, type Composition, type RefusedSurface, type Scenario, type Step } from "./trace.js";

export interface Selection {
  readonly surfaceId: string;
  readonly nodeId: string;
  /** Set when the selection points into a surface the engine refused (not rendered). */
  readonly refused?: true;
}

export interface DiagnosticEntry {
  readonly key: string;
  readonly d: Diagnostic;
  /** Where the decision was made: validating an event, composing, or resolving/rendering. */
  readonly source: "event" | "compose" | "render";
  /** Index of the event that produced it (source "event"). */
  readonly at?: number;
}

export interface ActionEntry {
  readonly id: number;
  /** The scenario whose preview made the call. */
  readonly scenario: string;
  /** Playhead position when the call was made. */
  readonly at: number;
  readonly action: string;
  readonly payload: unknown;
  readonly startedAt: number;
  readonly durationMs?: number;
  readonly outcome: "running" | "done" | "failed";
  readonly result?: string;
}

export interface Model {
  readonly example: Example;
  readonly scenario: Scenario;
  readonly steps: readonly Step[];
  readonly position: number;
  readonly setPosition: (n: number) => void;
  readonly store: EngineStore;
  readonly message: Message | undefined;
  readonly composition: Composition | undefined;
  readonly frames: readonly Frame[];
  /** Surfaces offered by an applied event and refused. */
  readonly refused: readonly RefusedSurface[];
  readonly diagnostics: readonly DiagnosticEntry[];
  readonly selection: Selection | undefined;
  readonly select: (s: Selection | undefined) => void;
  /** The part being explained: the one selected, or the one an answer opens on. */
  readonly shown: Selection | undefined;
  /** Outlines a part in the answer while a row about it is pointed at. */
  readonly peek: (s: Selection | undefined) => void;
  readonly registered: readonly string[];
  /** Actions called by this scenario's preview. */
  readonly actions: readonly ActionEntry[];
  readonly clearActions: () => void;
  readonly revealInSource: (nodeId: string) => void;
  readonly showDock: (tab: DockTab) => void;
}

export type DockTab = "source" | "nodes" | "events" | "data" | "diagnostics" | "actions" | "export";

export function diagKey(d: Diagnostic): string {
  return [d.code, d.severity, d.surfaceId ?? "", d.nodeId ?? "", d.prop ?? "", d.pointer ?? "", d.message].join("|");
}

export function framesOf(store: EngineStore, message: Message | undefined, composition: Composition | undefined, registry: Registry): Frame[] {
  if (!message) return [];
  const frames: Frame[] = [];
  for (const surface of surfacesOf(message)) {
    const frame = store.getFrame(message.id, surface.id) ?? computeFrame(message, surface, { registry });
    frames.push(frame);
  }
  if (composition?.surface) frames.push(computeFrame(message, composition.surface, { registry }));
  return frames;
}

export function mergeDiagnostics(steps: readonly Step[], position: number, composition: Composition | undefined, frames: readonly Frame[], render: readonly Diagnostic[]): DiagnosticEntry[] {
  const seen = new Set<string>();
  const out: DiagnosticEntry[] = [];
  const add = (d: Diagnostic, source: DiagnosticEntry["source"], at?: number) => {
    const key = diagKey(d);
    if (seen.has(key)) return;
    seen.add(key);
    out.push(at === undefined ? { key, d, source } : { key, d, source, at });
  };
  for (const step of steps.slice(0, position)) for (const d of step.diagnostics) add(d, "event", step.index);
  for (const d of composition?.diagnostics ?? []) add(d, "compose");
  for (const frame of frames) {
    for (const d of frame.diagnostics) add(d, "render");
    for (const node of Object.values(frame.nodes)) for (const d of node.diagnostics) add({ ...d, surfaceId: d.surfaceId ?? frame.surfaceId, nodeId: d.nodeId ?? node.id }, "render");
  }
  for (const d of render) add(d, "render");
  return out;
}

export const isComposed = (surfaceId: string) => surfaceId === COMPOSED_SURFACE_ID;

/** Value at a JSON pointer inside a plain object (props), without value-state semantics. */
export function at(root: unknown, pointer: string): unknown {
  if (pointer === "") return root;
  let current: unknown = root;
  for (const raw of pointer.slice(1).split("/")) {
    const token = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[token];
  }
  return current;
}

export function preview(value: unknown, max = 60): string {
  if (value === undefined) return "undefined";
  const text = typeof value === "string" ? JSON.stringify(value) : JSON.stringify(value);
  if (text === undefined) return String(value);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
