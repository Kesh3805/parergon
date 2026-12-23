/** A store for hosts that receive a run's events one at a time, and the words a run is told in, whichever renderer draws it. */
import type { Diagnostic } from "../protocol/diagnostics.js";
import { reduceRun, summarizeRun, type Artifact, type Lineage, type RunConfig, type RunState, type Step } from "./index.js";

export interface RunStore {
  readonly getState: () => RunState | undefined;
  /** Applies one event; returns what it said about it. */
  readonly push: (event: unknown) => readonly Diagnostic[];
  /** Starts again from a state, such as one rebuilt from a snapshot. */
  readonly reset: (state: RunState | undefined) => void;
  readonly subscribe: (listener: () => void) => () => void;
}

export function createRunStore(
  config: RunConfig = {},
  initial?: RunState,
): RunStore {
  let state = initial;
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((l) => l());
  return {
    getState: () => state,
    push(event) {
      const result = reduceRun(state, event, config);
      if (result.state !== state) {
        state = result.state;
        tell();
      }
      return result.diagnostics;
    },
    reset(next) {
      state = next;
      tell();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const seconds = (ms: number) =>
  `${ms < 10_000 ? (ms / 1000).toFixed(1) : Math.round(ms / 1000)} s`;
const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

function day(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(time);
}

export const STEP_WORD: Record<Step["status"], string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
  recovered: "Done on a later try",
  unfinished: "Did not finish",
};

/** What is said beside a step: how many tries it took, and how long. */
export function stepNote(step: Step): string {
  const tries = step.attempts.length;
  const ms = step.attempts[tries - 1]?.meta?.durationMs;
  const again = step.status === "recovered" ? `Try ${tries}` : step.status === "failed" && tries > 1 ? `${tries} tries` : "";
  return `${again}${step.status === "recovered" && ms !== undefined ? ", " : ""}${ms !== undefined ? seconds(ms) : ""}`;
}

/** The one line a finished run's steps fold into: where the figures came from, and what went wrong on the way. */
export function runLine(run: RunState): { readonly line: string; readonly recovered?: string; readonly failed?: string; readonly from?: string } {
  const sum = summarizeRun(run);
  const parts = [sum.sources.length ? plural(sum.sources.length, "source", "sources") : null, sum.rows !== undefined ? plural(sum.rows, "row", "rows") : null, sum.durationMs !== undefined ? seconds(sum.durationMs) : null].filter(Boolean);
  return {
    line: parts.length ? parts.join(", ") : plural(sum.steps, "step", "steps"),
    ...(sum.recovered ? { recovered: sum.recovered === 1 ? "One step worked on a second try" : `${sum.recovered} steps worked on a later try` } : {}),
    ...(sum.failed ? { failed: `${plural(sum.failed, "step", "steps")} did not finish` } : {}),
    ...(sum.sources.length ? { from: `From ${sum.sources.join(", ")}` } : {}),
  };
}

const NOT_SHOWN = { failed: "did not arrive", refused: "could not be shown", missing: "never arrived" } as const;
/** What stands in an artifact's place until it is there, or because it never will be. */
export function placeWords(artifact: Artifact): string {
  const kind = artifact.kind ?? "part";
  if (artifact.state === "reserved") return `Getting ${artifact.title ?? `the ${kind}`}`;
  if (artifact.state === "hydrated") return "";
  const name = artifact.title ? `${kind.charAt(0).toUpperCase()}${kind.slice(1)} \u201c${artifact.title}\u201d` : `The ${kind}`;
  return `${name} ${NOT_SHOWN[artifact.state]}${artifact.state === "failed" && artifact.reason ? `: ${artifact.reason}` : "."}`;
}
/** The line under an artifact: its source, the day it was read and how many rows. */
export const lineageLine = (l: Lineage): string => [l.source, l.asOf ? `as of ${day(l.asOf)}` : null, l.rowCount !== undefined ? plural(l.rowCount, "row", "rows") : null].filter(Boolean).join(", ");
/** Said at the end of a run that did not get there. */
export const endWords = (run: RunState): string | undefined =>
  run.status === "cancelled" ? "This answer was stopped." : run.status === "incomplete" || run.status === "error" ? "This answer did not finish. What arrived is shown." : undefined;
