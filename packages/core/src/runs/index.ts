/**
 * Runs: one answer's work, told as it happens (ADR-039).
 *
 * A run carries what the message stream does not: places reserved for artifacts before their data
 * exists, the artifacts when the host has their data, the steps behind them and every attempt at each
 * step, a reset when the host throws a turn away, and how the run ended. Prose stays in the message
 * stream; text points at an artifact with an anchor, `[[artifact:<id>]]`.
 *
 * Like the message reducer it is pure: (state, event, config) → result, with no clocks, randomness
 * or I/O, so a run replays the same way everywhere and a snapshot can be checked against its events.
 *
 * Invariants (each one has a test in test/runs.test.ts):
 *  R1  Events apply in `seq` order per run. A gap is buffered; a duplicate changes nothing.
 *  R2  The first event is `run.start` at seq 0, and nothing applies after `run.end`.
 *  R3  An artifact only ever moves forward: reserved → hydrated (by rising revision) | failed | refused,
 *      and when the run ends a place that never got its data becomes `missing`, never a skeleton forever.
 *  R4  A hydrated artifact's surface passes the same checks as any surface: a figure it types itself is
 *      refused, and the artifact is `refused`, not drawn.
 *  R5  A step keeps every attempt. A failure followed by success is `recovered`, never hidden as clean.
 *  R6  A reset starts the turn again: what the discarded turn reserved or ran is gone from the run.
 *  R7  serializeRun ∘ hydrateRun is the identity on everything a reader sees, and resuming from a
 *      snapshot with the events after `lastSeq` ends where replaying every event ends.
 *  R8  A snapshot is untrusted when it comes back: every surface and value in it is checked again.
 */
import { diag, type Diagnostic } from "../protocol/diagnostics.js";
import { checkJsonValue, hasOwn, isPlainObject, isSurfaceShape, isValidId } from "../protocol/guards.js";
import { DEFAULT_LIMITS, type Limits, type Policy } from "../protocol/limits.js";
import type { JsonValue, Surface } from "../protocol/types.js";
import type { Registry } from "../registry/registry.js";
import { validateSurface } from "../validate/surface.js";

export * from "./words.js";
export * from "./workspace.js";

export const RUN_PROTOCOL_VERSION = 1 as const;

/** Where an artifact's figures came from. Shown to the reader; never used to fetch anything. */
export interface Lineage {
  /** A name for the source, such as "Finance warehouse". */
  readonly source: string;
  /** When the data was read or last synced, ISO 8601. */
  readonly asOf?: string;
  readonly rowCount?: number;
  /** A short, display-only preview of the query. Never run. */
  readonly query?: string;
  /** The host's own revision or snapshot id for the data. Opaque. */
  readonly revision?: string;
}

/** Enough to hold the place at its final size, so text does not jump when the artifact arrives. */
export interface ArtifactLayout {
  /** In CSS pixels. */
  readonly minHeight: number;
  /** Width over height, when the artifact keeps a shape. */
  readonly aspectRatio?: number;
}

interface RunEnvelope {
  readonly v: typeof RUN_PROTOCOL_VERSION;
  readonly runId: string;
  /** Monotonic per run, from 0. */
  readonly seq: number;
}

export interface RunStartEvent extends RunEnvelope {
  readonly type: "run.start";
}
export interface ArtifactReservedEvent extends RunEnvelope {
  readonly type: "artifact.reserved";
  readonly artifactId: string;
  /** What it will be, for the placeholder's words: "chart", "table", "figure"… */
  readonly kind: string;
  readonly title?: string;
  readonly layout?: ArtifactLayout;
  /** The step whose result it will show. */
  readonly stepId?: string;
}
export interface ArtifactHydratedEvent extends RunEnvelope {
  readonly type: "artifact.hydrated";
  readonly artifactId: string;
  /** Rises with each new version of the same artifact; an older or equal one changes nothing. */
  readonly revision: number;
  readonly surface: Surface;
  /** Host data the surface binds to. Trusted, as message data is. */
  readonly data: JsonValue;
  readonly lineage?: Lineage;
}
export interface ArtifactFailedEvent extends RunEnvelope {
  readonly type: "artifact.failed";
  readonly artifactId: string;
  /** Shown to the reader: plain words, no stack traces or values. */
  readonly reason: string;
}
export type AttemptStatus = "running" | "done" | "failed";
export interface StepMeta {
  readonly rows?: number;
  readonly durationMs?: number;
  readonly source?: string;
  readonly query?: string;
}
export interface StepAttemptEvent extends RunEnvelope {
  readonly type: "step.attempt";
  readonly stepId: string;
  /** From 1. A new number is a new attempt; the same number updates that attempt. */
  readonly attempt: number;
  readonly label?: string;
  readonly status: AttemptStatus;
  readonly meta?: StepMeta;
}
export interface RunResetEvent extends RunEnvelope {
  readonly type: "run.reset";
}
export type RunEnd = "complete" | "incomplete" | "error" | "cancelled";
export interface RunEndEvent extends RunEnvelope {
  readonly type: "run.end";
  readonly status: RunEnd;
}

export type RunEvent = RunStartEvent | ArtifactReservedEvent | ArtifactHydratedEvent | ArtifactFailedEvent | StepAttemptEvent | RunResetEvent | RunEndEvent;

export type ArtifactState = "reserved" | "hydrated" | "failed" | "refused" | "missing";

export interface Artifact {
  readonly id: string;
  readonly state: ArtifactState;
  readonly kind?: string;
  readonly title?: string;
  readonly layout?: ArtifactLayout;
  readonly stepId?: string;
  readonly revision?: number;
  readonly surface?: Surface;
  readonly data?: JsonValue;
  readonly lineage?: Lineage;
  /** Why it failed, in the host's words, or why it was refused. */
  readonly reason?: string;
}

export interface Attempt {
  readonly attempt: number;
  readonly status: AttemptStatus;
  readonly meta?: StepMeta;
}

/** `recovered`: an attempt failed and a later one succeeded. `unfinished`: the run ended while it ran. */
export type StepStatus = "running" | "done" | "failed" | "recovered" | "unfinished";

export interface Step {
  readonly id: string;
  readonly label: string;
  readonly status: StepStatus;
  readonly attempts: readonly Attempt[];
}

export type RunStatus = "live" | RunEnd;

export interface RunState {
  readonly runId: string;
  readonly status: RunStatus;
  /** How many times the turn was started again. */
  readonly resets: number;
  /** The next seq this run applies. */
  readonly next: number;
  readonly buffer: { readonly [seq: string]: RunEvent };
  readonly artifacts: { readonly [id: string]: Artifact };
  /** Artifact ids in the order they were first heard of. */
  readonly order: readonly string[];
  readonly steps: { readonly [id: string]: Step };
  readonly stepOrder: readonly string[];
}

export interface RunConfig {
  readonly limits?: Limits;
  readonly registry?: Registry;
  readonly policy?: Policy;
}

export interface RunResult {
  readonly state: RunState;
  readonly diagnostics: readonly Diagnostic[];
}

const MAX_ATTEMPTS = 20;
const MAX_ITEMS = 200;
const MAX_WORDS = 500;

export function emptyRun(runId: string): RunState {
  return { runId, status: "live", resets: 0, next: 0, buffer: {}, artifacts: {}, order: [], steps: {}, stepOrder: [] };
}

const words = (value: unknown, max = MAX_WORDS): value is string => typeof value === "string" && value.length > 0 && value.length <= max;
const count = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const optional = (event: Record<string, unknown>, key: string, test: (value: unknown) => boolean) => !hasOwn(event, key) || test(event[key]);

function isLineage(value: unknown): value is Lineage {
  return (
    isPlainObject(value) &&
    words(value.source, 200) &&
    optional(value, "asOf", (v) => words(v, 64)) &&
    optional(value, "rowCount", count) &&
    optional(value, "query", (v) => words(v, 2_000)) &&
    optional(value, "revision", (v) => words(v, 200))
  );
}

function isMeta(value: unknown): value is StepMeta {
  return (
    isPlainObject(value) &&
    optional(value, "rows", count) &&
    optional(value, "durationMs", (v) => typeof v === "number" && Number.isFinite(v) && v >= 0) &&
    optional(value, "source", (v) => words(v, 200)) &&
    optional(value, "query", (v) => words(v, 2_000))
  );
}

function isLayout(value: unknown): value is ArtifactLayout {
  const finite = (v: unknown, max: number) => typeof v === "number" && Number.isFinite(v) && v > 0 && v <= max;
  return isPlainObject(value) && finite(value.minHeight, 4_000) && optional(value, "aspectRatio", (v) => finite(v, 20));
}

/** Checks the shape of one event. The reason names a field, never a value (threat model T7). */
export function parseRunEvent(value: unknown, limits: Limits = DEFAULT_LIMITS): { ok: true; event: RunEvent } | { ok: false; reason: string } {
  const no = (reason: string) => ({ ok: false as const, reason });
  if (!isPlainObject(value)) return no("not an object");
  if (value.v !== RUN_PROTOCOL_VERSION) return no("unknown version");
  if (!isValidId(value.runId, limits)) return no("runId");
  if (!count(value.seq)) return no("seq");
  const id = (key: string) => isValidId(value[key], limits);
  switch (value.type) {
    case "run.start":
    case "run.reset":
      break;
    case "run.end":
      if (!["complete", "incomplete", "error", "cancelled"].includes(value.status as string)) return no("status");
      break;
    case "artifact.reserved":
      if (!id("artifactId")) return no("artifactId");
      if (!words(value.kind, 40)) return no("kind");
      if (!optional(value, "title", (v) => words(v, 300))) return no("title");
      if (!optional(value, "layout", isLayout)) return no("layout");
      if (!optional(value, "stepId", (v) => isValidId(v, limits))) return no("stepId");
      break;
    case "artifact.hydrated": {
      if (!id("artifactId")) return no("artifactId");
      if (!count(value.revision)) return no("revision");
      if (!isSurfaceShape(value.surface)) return no("surface");
      if (!hasOwn(value, "data") || checkJsonValue(value.data, limits) !== undefined) return no("data");
      if (!optional(value, "lineage", isLineage)) return no("lineage");
      break;
    }
    case "artifact.failed":
      if (!id("artifactId")) return no("artifactId");
      if (!words(value.reason)) return no("reason");
      break;
    case "step.attempt":
      if (!id("stepId")) return no("stepId");
      if (!count(value.attempt) || value.attempt < 1 || value.attempt > MAX_ATTEMPTS) return no("attempt");
      if (!["running", "done", "failed"].includes(value.status as string)) return no("status");
      if (!optional(value, "label", (v) => words(v, 300))) return no("label");
      if (!optional(value, "meta", isMeta)) return no("meta");
      break;
    default:
      return no("type");
  }
  return { ok: true, event: value as unknown as RunEvent };
}

function stepStatus(attempts: readonly Attempt[]): StepStatus {
  const last = attempts[attempts.length - 1]!;
  if (last.status === "done") return attempts.some((a) => a.status === "failed") ? "recovered" : "done";
  return last.status;
}

function withArtifact(state: RunState, artifact: Artifact): RunState {
  const known = hasOwn(state.artifacts, artifact.id);
  return { ...state, artifacts: { ...state.artifacts, [artifact.id]: artifact }, order: known ? state.order : [...state.order, artifact.id] };
}

function checkSurface(surface: Surface, runId: string, config: RunConfig): Diagnostic[] | undefined {
  const result = validateSurface(surface, { limits: config.limits ?? DEFAULT_LIMITS, registry: config.registry, policy: config.policy, allowStaged: false, messageId: runId });
  return result.ok ? undefined : result.diagnostics.slice();
}

function apply(state: RunState, event: RunEvent, config: RunConfig): RunResult {
  const at = { messageId: state.runId, seq: event.seq };
  const keep = (d: Diagnostic): RunResult => ({ state, diagnostics: [d] });
  if (event.type === "run.start") return event.seq === 0 ? { state, diagnostics: [] } : keep(diag("event.invalid", "error", "run.start must be a run's first event", at));
  if (state.next === 0 && event.seq === 0) return keep(diag("event.invalid", "error", "A run must open with run.start", at));

  switch (event.type) {
    case "run.end": {
      const artifacts: Record<string, Artifact> = {};
      for (const id of state.order) {
        const a = state.artifacts[id]!;
        artifacts[id] = a.state === "reserved" ? { ...a, state: "missing" } : a;
      }
      const steps: Record<string, Step> = {};
      for (const id of state.stepOrder) {
        const s = state.steps[id]!;
        steps[id] = s.status === "running" ? { ...s, status: "unfinished" } : s;
      }
      return { state: { ...state, status: event.status, artifacts, steps }, diagnostics: [] };
    }
    case "run.reset":
      return { state: { ...state, resets: state.resets + 1, artifacts: {}, order: [], steps: {}, stepOrder: [] }, diagnostics: [] };
    case "artifact.reserved": {
      const had = state.artifacts[event.artifactId];
      if (had) return keep(diag("event.invalid", "warning", `Artifact "${event.artifactId}" is already known; the reservation changes nothing`, at));
      if (state.order.length >= MAX_ITEMS) return keep(diag("surface.too-many", "error", "Too many artifacts in one run", at));
      const reserved: Artifact = { id: event.artifactId, state: "reserved", kind: event.kind, ...pick(event, "title", "layout", "stepId") };
      return { state: withArtifact(state, reserved), diagnostics: [] };
    }
    case "artifact.hydrated": {
      const had = state.artifacts[event.artifactId];
      if (had && had.state !== "reserved" && had.state !== "hydrated") return keep(diag("event.invalid", "warning", `Artifact "${event.artifactId}" has already ${had.state === "failed" ? "failed" : "been refused"}`, at));
      if (had?.revision !== undefined && event.revision <= had.revision) return keep(diag("stream.stale-event", "info", `Revision ${event.revision} of "${event.artifactId}" is not newer than ${had.revision}`, at));
      if (!had && state.order.length >= MAX_ITEMS) return keep(diag("surface.too-many", "error", "Too many artifacts in one run", at));
      const base: Artifact = had ?? { id: event.artifactId, state: "reserved" };
      const refused = checkSurface(event.surface, state.runId, config);
      if (refused) {
        // R4: the reader is told something is missing; the reasons go to the host, not the page.
        const next: Artifact = { ...strip(base), state: "refused", reason: "The plan for this was refused." };
        return { state: withArtifact(state, next), diagnostics: [diag("surface.invalid", "error", `Artifact "${event.artifactId}" was refused`, at), ...refused] };
      }
      const next: Artifact = { ...base, state: "hydrated", revision: event.revision, surface: event.surface, data: event.data, ...pick(event, "lineage") };
      return { state: withArtifact(state, next), diagnostics: [] };
    }
    case "artifact.failed": {
      const had = state.artifacts[event.artifactId];
      if (had && had.state !== "reserved") return keep(diag("event.invalid", "warning", `Artifact "${event.artifactId}" is no longer waiting`, at));
      if (!had && state.order.length >= MAX_ITEMS) return keep(diag("surface.too-many", "error", "Too many artifacts in one run", at));
      return { state: withArtifact(state, { ...(had ?? { id: event.artifactId }), state: "failed", reason: event.reason }), diagnostics: [] };
    }
    case "step.attempt": {
      const had = state.steps[event.stepId];
      if (!had && state.stepOrder.length >= MAX_ITEMS) return keep(diag("event.invalid", "error", "Too many steps in one run", at));
      const attempts = (had?.attempts ?? []).slice();
      const index = attempts.findIndex((a) => a.attempt === event.attempt);
      const last = attempts[attempts.length - 1];
      if (index < 0 && last && event.attempt < last.attempt) return keep(diag("stream.stale-event", "warning", `Attempt ${event.attempt} of "${event.stepId}" is older than attempt ${last.attempt}`, at));
      if (index >= 0 && attempts[index]!.status !== "running") return keep(diag("event.invalid", "warning", `Attempt ${event.attempt} of "${event.stepId}" has already ended`, at));
      const attempt: Attempt = { attempt: event.attempt, status: event.status, ...pick(event, "meta") };
      if (index >= 0) attempts[index] = attempt;
      else attempts.push(attempt);
      const label = event.label ?? had?.label ?? event.stepId;
      const step: Step = { id: event.stepId, label, status: stepStatus(attempts), attempts };
      return { state: { ...state, steps: { ...state.steps, [step.id]: step }, stepOrder: had ? state.stepOrder : [...state.stepOrder, step.id] }, diagnostics: [] };
    }
  }
}

function pick<T extends object, K extends keyof T>(from: T, ...keys: K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const key of keys) if (hasOwn(from, key as string) && from[key] !== undefined) out[key] = from[key];
  return out;
}

/** A refused or failed artifact keeps where it stood and what it was, and nothing it would have shown. */
function strip(artifact: Artifact): Artifact {
  const { surface: _surface, data: _data, revision: _revision, lineage: _lineage, ...kept } = artifact;
  return kept;
}

/** Applies one event, or buffers it until the events before it arrive (R1, R2). */
export function reduceRun(state: RunState | undefined, input: unknown, config: RunConfig = {}): RunResult {
  const limits = config.limits ?? DEFAULT_LIMITS;
  const parsed = parseRunEvent(input, limits);
  if (!parsed.ok) return { state: state ?? emptyRun(""), diagnostics: [diag("event.invalid", "error", `Run event refused: ${parsed.reason}`)] };
  const event = parsed.event;
  let run = state ?? emptyRun(event.runId);
  const at = { messageId: run.runId, seq: event.seq };
  if (event.runId !== run.runId) return { state: run, diagnostics: [diag("event.invalid", "error", "The event is for another run", at)] };
  if (event.seq < run.next || hasOwn(run.buffer, String(event.seq))) return { state: run, diagnostics: [diag("stream.duplicate", "info", "Already applied or waiting", at)] };
  if (run.status !== "live") return { state: run, diagnostics: [diag("stream.after-end", "error", "The run has ended", at)] };
  if (event.seq > run.next) {
    if (Object.keys(run.buffer).length >= limits.maxBufferedEvents) return { state: run, diagnostics: [diag("stream.buffer-overflow", "error", "Too many events are waiting for a gap to close", at)] };
    return { state: { ...run, buffer: { ...run.buffer, [String(event.seq)]: event } }, diagnostics: [] };
  }
  const diagnostics: Diagnostic[] = [];
  let next: RunEvent | undefined = event;
  while (next) {
    const result = apply(run, next, config);
    diagnostics.push(...result.diagnostics);
    run = { ...result.state, next: run.next + 1 };
    const buffer: Record<string, RunEvent> = { ...run.buffer };
    delete buffer[String(next.seq)];
    run = { ...run, buffer };
    next = run.status === "live" ? buffer[String(run.next)] : undefined;
    // Whatever waited past the end can never apply.
    if (run.status !== "live" && Object.keys(buffer).length > 0) {
      diagnostics.push(diag("stream.after-end", "warning", `${Object.keys(buffer).length} waiting event(s) came after the end`, { messageId: run.runId }));
      run = { ...run, buffer: {} };
    }
  }
  return { state: run, diagnostics };
}

/** Replays a list of events from nothing. */
export function replayRun(events: readonly unknown[], config: RunConfig = {}): RunResult {
  let state: RunState | undefined;
  const diagnostics: Diagnostic[] = [];
  for (const event of events) {
    const result = reduceRun(state, event, config);
    state = result.state;
    diagnostics.push(...result.diagnostics);
  }
  return { state: state ?? emptyRun(""), diagnostics };
}

/** The cursor to ask a server to resume after: every event up to it has applied. */
export const resumeAfter = (state: RunState): number => state.next - 1;

/* Snapshots ---------------------------------------------------------------------------------- */

/** A run as it stands, compacted: what to keep instead of hundreds of events (R7). */
export interface RunSnapshot {
  readonly v: typeof RUN_PROTOCOL_VERSION;
  readonly runId: string;
  readonly status: RunStatus;
  readonly resets: number;
  /** The last seq that applied; resume after it. */
  readonly lastSeq: number;
  readonly artifacts: readonly Artifact[];
  readonly steps: readonly Step[];
}

export function serializeRun(state: RunState): RunSnapshot {
  return {
    v: RUN_PROTOCOL_VERSION,
    runId: state.runId,
    status: state.status,
    resets: state.resets,
    lastSeq: state.next - 1,
    artifacts: state.order.map((id) => state.artifacts[id]!),
    steps: state.stepOrder.map((id) => state.steps[id]!),
  };
}

const ARTIFACT_STATES: readonly string[] = ["reserved", "hydrated", "failed", "refused", "missing"];
const STEP_STATES: readonly string[] = ["running", "done", "failed", "recovered", "unfinished"];
const RUN_STATES: readonly string[] = ["live", "complete", "incomplete", "error", "cancelled"];

/**
 * Rebuilds a run from a snapshot that came back from storage or another server, so untrusted (R8):
 * every field is checked and every surface validated again, and a surface that no longer passes is
 * refused rather than drawn.
 */
export function hydrateRun(snapshot: unknown, config: RunConfig = {}): RunResult {
  const limits = config.limits ?? DEFAULT_LIMITS;
  const no = (reason: string): RunResult => ({ state: emptyRun(""), diagnostics: [diag("event.invalid", "error", `Run snapshot refused: ${reason}`)] });
  if (!isPlainObject(snapshot) || snapshot.v !== RUN_PROTOCOL_VERSION) return no("version");
  if (!isValidId(snapshot.runId, limits)) return no("runId");
  if (!RUN_STATES.includes(snapshot.status as string)) return no("status");
  if (!count(snapshot.resets) || typeof snapshot.lastSeq !== "number" || !Number.isSafeInteger(snapshot.lastSeq) || snapshot.lastSeq < -1) return no("cursor");
  if (!Array.isArray(snapshot.artifacts) || snapshot.artifacts.length > MAX_ITEMS || !Array.isArray(snapshot.steps) || snapshot.steps.length > MAX_ITEMS) return no("lists");
  const runId = snapshot.runId;
  const diagnostics: Diagnostic[] = [];
  let state: RunState = { ...emptyRun(runId), status: snapshot.status as RunStatus, resets: snapshot.resets, next: snapshot.lastSeq + 1 };
  for (const raw of snapshot.artifacts as unknown[]) {
    if (!isPlainObject(raw) || !isValidId(raw.id, limits) || !ARTIFACT_STATES.includes(raw.state as string) || hasOwn(state.artifacts, raw.id as string)) return no("artifact");
    if (!optional(raw, "kind", (v) => words(v, 40)) || !optional(raw, "title", (v) => words(v, 300)) || !optional(raw, "layout", isLayout) || !optional(raw, "stepId", (v) => isValidId(v, limits)) || !optional(raw, "reason", words)) return no("artifact");
    let artifact: Artifact = pick(raw as unknown as Artifact, "id", "state", "kind", "title", "layout", "stepId", "reason");
    if (raw.state === "hydrated") {
      if (!count(raw.revision) || !isSurfaceShape(raw.surface) || !hasOwn(raw, "data") || checkJsonValue(raw.data, limits) !== undefined || !optional(raw, "lineage", isLineage)) return no("artifact");
      const refused = checkSurface(raw.surface, runId, config);
      if (refused) {
        diagnostics.push(diag("surface.invalid", "error", `Artifact "${raw.id as string}" in the snapshot was refused`, { messageId: runId }), ...refused);
        artifact = { ...strip(artifact), state: "refused", reason: "The plan for this was refused." };
      } else artifact = { ...artifact, revision: raw.revision, surface: raw.surface, data: raw.data as JsonValue, ...pick(raw as unknown as Artifact, "lineage") };
    }
    state = withArtifact(state, artifact);
  }
  for (const raw of snapshot.steps as unknown[]) {
    if (!isPlainObject(raw) || !isValidId(raw.id, limits) || !words(raw.label, 300) || !STEP_STATES.includes(raw.status as string) || hasOwn(state.steps, raw.id as string)) return no("step");
    if (!Array.isArray(raw.attempts) || raw.attempts.length < 1 || raw.attempts.length > MAX_ATTEMPTS) return no("step");
    const attempts: Attempt[] = [];
    for (const a of raw.attempts as unknown[]) {
      if (!isPlainObject(a) || !count(a.attempt) || !["running", "done", "failed"].includes(a.status as string) || !optional(a, "meta", isMeta)) return no("step");
      attempts.push(pick(a as unknown as Attempt, "attempt", "status", "meta"));
    }
    // The status is worked out again from the attempts rather than believed.
    const derived = stepStatus(attempts);
    const status = derived === "running" && raw.status === "unfinished" ? "unfinished" : derived;
    state = { ...state, steps: { ...state.steps, [raw.id as string]: { id: raw.id as string, label: raw.label as string, status, attempts } }, stepOrder: [...state.stepOrder, raw.id as string] };
  }
  return { state, diagnostics };
}

/* What the reader is told when it is done ---------------------------------------------------- */

export interface RunSummary {
  /** Distinct sources, in the order first seen. */
  readonly sources: readonly string[];
  /** Total rows read, only when every drawn artifact says how many. */
  readonly rows?: number;
  /** Total time of the steps' final attempts, only when every one says. */
  readonly durationMs?: number;
  readonly steps: number;
  readonly recovered: number;
  readonly failed: number;
  /** Places that never got their data, failed or were refused. */
  readonly unshown: number;
}

export function summarizeRun(state: RunState): RunSummary {
  const sources: string[] = [];
  let rows: number | undefined = 0;
  const bySource = new Map<string, number>();
  let durationMs: number | undefined = 0;
  let unshown = 0;
  let drawn = 0;
  for (const id of state.order) {
    const a = state.artifacts[id]!;
    if (a.state !== "hydrated") {
      if (a.state !== "reserved") unshown++;
      continue;
    }
    drawn++;
    if (a.lineage && !sources.includes(a.lineage.source)) sources.push(a.lineage.source);
    // Two artifacts drawn from one read share its rows: count each source once, at its largest.
    if (a.lineage?.rowCount === undefined) rows = undefined;
    else if (rows !== undefined) bySource.set(a.lineage.source, Math.max(bySource.get(a.lineage.source) ?? 0, a.lineage.rowCount));
  }
  if (rows !== undefined) rows = [...bySource.values()].reduce((n, r) => n + r, 0);
  // Rows the steps say they read are the better count, when every finished step gives one.
  const finished = state.stepOrder.map((id) => state.steps[id]!).filter((s) => s.status === "done" || s.status === "recovered");
  const read = finished.map((s) => s.attempts[s.attempts.length - 1]!.meta?.rows);
  if (read.length > 0 && read.every((r) => r !== undefined)) rows = read.reduce((n, r) => n + r!, 0);
  for (const id of state.stepOrder) {
    const s = state.steps[id]!;
    const last = s.attempts[s.attempts.length - 1]!;
    if (last.meta?.source && !sources.includes(last.meta.source)) sources.push(last.meta.source);
    // Time spent on failed tries counts too.
    durationMs = durationMs !== undefined && last.meta?.durationMs !== undefined ? durationMs + s.attempts.reduce((n, t) => n + (t.meta?.durationMs ?? 0), 0) : undefined;
  }
  const steps = state.stepOrder.map((id) => state.steps[id]!);
  return {
    sources,
    ...(drawn > 0 && rows !== undefined ? { rows } : {}),
    ...(steps.length > 0 && durationMs !== undefined ? { durationMs } : {}),
    steps: steps.length,
    recovered: steps.filter((s) => s.status === "recovered").length,
    failed: steps.filter((s) => s.status === "failed" || s.status === "unfinished").length,
    unshown,
  };
}

/* Anchors in prose --------------------------------------------------------------------------- */

export type ProseSegment = { readonly text: string } | { readonly artifactId: string };

const ANCHOR = /\[\[artifact:([A-Za-z0-9_.:-]{1,128})\]\]/g;

/**
 * Splits prose at its anchors, `[[artifact:<id>]]`. While text streams, a half-written anchor at the
 * end is held back rather than shown as brackets.
 */
export function splitProse(text: string, streaming = false): ProseSegment[] {
  let body = text;
  if (streaming) {
    const open = body.lastIndexOf("[[");
    if (open >= 0 && body.indexOf("]]", open) < 0 && /^\[\[(a(r(t(i(f(a(c(t(:[A-Za-z0-9_.:-]*)?)?)?)?)?)?)?)?)?$/.test(body.slice(open))) body = body.slice(0, open);
  }
  const out: ProseSegment[] = [];
  let from = 0;
  for (const match of body.matchAll(ANCHOR)) {
    if (match.index > from) out.push({ text: body.slice(from, match.index) });
    out.push({ artifactId: match[1]! });
    from = match.index + match[0].length;
  }
  if (from < body.length) out.push({ text: body.slice(from) });
  return out;
}

/* Typed artifacts ---------------------------------------------------------------------------- */

/**
 * A fixed contract for hosts that do not let a model compose interface: the host says what kind of
 * artifact it is and where its data is, and gets a surface that passes the same checks as any other.
 * The figures stay in the data; the spec only names fields and paths.
 */
export type TypedArtifact =
  | { readonly kind: "metric"; readonly label: string; readonly path: string; readonly unit?: string; readonly delta?: string; readonly goodWhen?: "up" | "down" }
  | { readonly kind: "series"; readonly title: string; readonly path: string; readonly x: string; readonly y: readonly string[]; readonly labels?: readonly string[]; readonly unit?: string; readonly chart?: "line" | "bar" }
  | { readonly kind: "table"; readonly caption: string; readonly path: string; readonly columns: readonly { readonly key: string; readonly label: string; readonly unit?: string; readonly align?: "start" | "end" }[] };

export function compileArtifact(id: string, spec: TypedArtifact): Surface {
  const root = (type: string, props: Record<string, unknown>): Surface => ({ id, revision: 0, rootId: "root", nodes: { root: { id: "root", type, props } } });
  switch (spec.kind) {
    case "metric":
      return root("Kpi", {
        label: spec.label,
        value: { path: spec.path },
        ...(spec.unit ? { unit: spec.unit } : {}),
        ...(spec.delta ? { delta: { path: spec.delta } } : {}),
        ...(spec.goodWhen ? { goodWhen: spec.goodWhen } : {}),
      });
    case "series":
      return root(spec.chart === "bar" ? "BarChart" : "LineChart", {
        title: spec.title,
        data: { path: spec.path },
        x: spec.x,
        y: spec.y,
        ...(spec.labels ? { labels: spec.labels } : {}),
        ...(spec.unit ? { unit: spec.unit } : {}),
      });
    case "table":
      return root("Table", { caption: spec.caption, rows: { path: spec.path }, columns: spec.columns });
  }
}

/* The dock: artifacts kept beside the conversation (ADR-043) ---------------------------------- */

/**
 * An artifact kept on the dock: a copy of one revision, under the same identity (run and artifact id)
 * and with the same lineage. Pinning never changes what the artifact is or where it came from.
 */
export interface Pin {
  /** `${runId}/${artifactId}`: the artifact's identity, which pinning keeps. */
  readonly key: string;
  readonly runId: string;
  readonly artifactId: string;
  readonly revision: number;
  readonly kind?: string;
  readonly title?: string;
  readonly surface: Surface;
  readonly data: JsonValue;
  readonly lineage?: Lineage;
  /** When the reader pinned it, ISO 8601, from the host's clock. */
  readonly pinnedAt: string;
}

export interface Dock {
  readonly pins: readonly Pin[];
}

/** More than this and the oldest pin makes room: a dock is a shelf, not an archive. */
export const MAX_PINS = 24;

export const emptyDock = (): Dock => ({ pins: [] });
export const pinKey = (runId: string, artifactId: string): string => `${runId}/${artifactId}`;

/**
 * Keeps a hydrated artifact on the dock. Pinning the same artifact again replaces its copy with this
 * revision and keeps its place; anything not hydrated is not pinned.
 */
export function pinArtifact(dock: Dock, runId: string, artifact: Artifact, pinnedAt: string): Dock {
  if (artifact.state !== "hydrated" || !artifact.surface || artifact.revision === undefined) return dock;
  const pin: Pin = {
    key: pinKey(runId, artifact.id),
    runId,
    artifactId: artifact.id,
    revision: artifact.revision,
    surface: artifact.surface,
    data: artifact.data ?? null,
    pinnedAt,
    ...pick(artifact, "kind", "title", "lineage"),
  };
  const at = dock.pins.findIndex((p) => p.key === pin.key);
  if (at >= 0) return { pins: dock.pins.map((p, i) => (i === at ? pin : p)) };
  return { pins: [...dock.pins, pin].slice(-MAX_PINS) };
}

export const unpin = (dock: Dock, key: string): Dock => ({ pins: dock.pins.filter((p) => p.key !== key) });

/**
 * What a pinned copy is, next to what the conversation now holds:
 * - current: the run still shows this artifact at this revision.
 * - stale: the run has a newer revision; the pin is a snapshot of an earlier one.
 * - historical: no live run shows it (a restored or closed conversation); it is what it was.
 */
export type Freshness = { readonly kind: "current" } | { readonly kind: "stale"; readonly latest: number } | { readonly kind: "historical" };

export function freshness(pin: Pin, live: Artifact | undefined): Freshness {
  if (!live || live.state !== "hydrated" || live.revision === undefined) return { kind: "historical" };
  if (live.revision > pin.revision) return { kind: "stale", latest: live.revision };
  return { kind: "current" };
}

export interface DockSnapshot {
  readonly v: typeof RUN_PROTOCOL_VERSION;
  readonly pins: readonly Pin[];
}

export const serializeDock = (dock: Dock): DockSnapshot => ({ v: RUN_PROTOCOL_VERSION, pins: dock.pins });

/**
 * Rebuilds a dock that came back from storage, so untrusted, as a run snapshot is (R8): every field is
 * checked and every surface validated again. A pin that no longer passes is dropped and said so.
 */
export function hydrateDock(snapshot: unknown, config: RunConfig = {}): { dock: Dock; diagnostics: Diagnostic[] } {
  const limits = config.limits ?? DEFAULT_LIMITS;
  const diagnostics: Diagnostic[] = [];
  if (!isPlainObject(snapshot) || snapshot.v !== RUN_PROTOCOL_VERSION || !Array.isArray(snapshot.pins) || snapshot.pins.length > MAX_PINS) {
    return { dock: emptyDock(), diagnostics: [diag("event.invalid", "error", "Dock snapshot refused")] };
  }
  const pins: Pin[] = [];
  for (const raw of snapshot.pins as unknown[]) {
    const ok =
      isPlainObject(raw) &&
      isValidId(raw.runId, limits) &&
      isValidId(raw.artifactId, limits) &&
      raw.key === pinKey(raw.runId as string, raw.artifactId as string) &&
      count(raw.revision) &&
      typeof raw.pinnedAt === "string" &&
      !Number.isNaN(Date.parse(raw.pinnedAt)) &&
      isSurfaceShape(raw.surface) &&
      hasOwn(raw, "data") &&
      checkJsonValue(raw.data, limits) === undefined &&
      optional(raw, "kind", (v) => words(v, 40)) &&
      optional(raw, "title", (v) => words(v, 300)) &&
      optional(raw, "lineage", isLineage) &&
      !pins.some((p) => p.key === raw.key);
    if (!ok) {
      diagnostics.push(diag("event.invalid", "error", "A pin in the dock snapshot was dropped"));
      continue;
    }
    const refused = checkSurface(raw.surface as Surface, raw.runId as string, config);
    if (refused) {
      diagnostics.push(diag("surface.invalid", "error", `Pinned "${raw.artifactId as string}" was refused`), ...refused);
      continue;
    }
    pins.push({ ...(pick(raw as unknown as Pin, "key", "runId", "artifactId", "revision", "surface", "data", "pinnedAt", "kind", "title", "lineage") as Pin) });
  }
  return { dock: { pins }, diagnostics };
}
