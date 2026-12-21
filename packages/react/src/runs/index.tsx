"use client";
/**
 * Runs in React (ADR-039): an answer whose artifacts have places before they have data, whose steps
 * are shown while they run and folded into one line when they are done, and whose prose points at
 * its artifacts with `[[artifact:<id>]]`. Loaded on its own, so the first load does not grow.
 */
import type { Diagnostic } from "@parergon/core";
import {
  reduceRun,
  splitProse,
  summarizeRun,
  type Artifact,
  type RunConfig,
  type RunState,
  type Step,
} from "@parergon/core/runs";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { useBeforePaint } from "../arrival.js";
import { useMotionCoordinator, type MotionEvent } from "../experience/index.js";
import { ParergonMessage } from "../message.js";
import { useParergon } from "../provider.js";
import { PlaceActions, useWorkspace } from "./workspace.js";

export { ParergonWorkspace, exportArtifact, freshnessText, useWorkspace, type ArtifactRecord, type ParergonWorkspaceProps } from "./workspace.js";

export * from "@parergon/core/runs";

/* A store, for hosts that receive events one at a time --------------------------------------- */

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

export function useRun(store: RunStore): RunState | undefined {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

/* Words -------------------------------------------------------------------------------------- */

const seconds = (ms: number) =>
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

const STEP_WORD: Record<Step["status"], string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
  recovered: "Done on a later try",
  unfinished: "Did not finish",
};

/* Pieces ------------------------------------------------------------------------------------- */

/** True once the run's first commit is on the page, and never for a run drawn from history. */
const LiveRun = createContext<{ current: boolean }>({ current: false });

/** Asks the nearest experience boundary's coordinator for a motion when `key` changes. */
function useCoordinated(ref: RefObject<Element | null>, event: MotionEvent | undefined, target: string, key: string): void {
  const coordinator = useMotionCoordinator();
  const live = useContext(LiveRun);
  useBeforePaint(() => {
    if (coordinator && live.current && event && ref.current) coordinator.request({ id: `${target}#${key}`, event, target }, ref.current);
  }, [coordinator, event, target, key]);
}

const SETTLE_EVENT: Partial<Record<Step["status"], MotionEvent>> = { done: "tool.complete", failed: "tool.complete", recovered: "tool.recover" };

function StepRow({ step }: { step: Step }) {
  const row = useRef<HTMLLIElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  useCoordinated(row, "tool.start", `step:${step.id}`, "start");
  useCoordinated(mark, SETTLE_EVENT[step.status], `mark:${step.id}`, step.status);
  const last = step.attempts[step.attempts.length - 1]!;
  const tries = step.attempts.length;
  return (
    <li ref={row} className="prg-run-step" data-status={step.status}>
      <span ref={mark} className="prg-run-mark" aria-hidden="true" />
      <span className="prg-run-label">{step.label}</span>
      <small>
        <span className="prg-sr">{STEP_WORD[step.status]}. </span>
        {step.status === "recovered"
          ? `Try ${tries}`
          : step.status === "failed" && tries > 1
            ? `${tries} tries`
            : null}
        {step.status === "recovered" && last.meta?.durationMs !== undefined
          ? ", "
          : null}
        {last.meta?.durationMs !== undefined
          ? seconds(last.meta.durationMs)
          : null}
      </small>
    </li>
  );
}

function Steps({ run }: { run: RunState }) {
  const steps = run.stepOrder.map((id) => run.steps[id]!);
  if (steps.length === 0) return null;
  const list = (
    <ol className="prg-run-steps">
      {steps.map((step) => (
        <StepRow key={step.id} step={step} />
      ))}
    </ol>
  );
  if (run.status === "live") {
    return (
      <div
        className="prg-run-work"
        role="status"
        aria-live="polite"
        aria-label="Working"
      >
        {list}
      </div>
    );
  }
  // Done: one line that says where the figures came from, and the steps behind it on request.
  const sum = summarizeRun(run);
  const parts = [
    sum.sources.length ? plural(sum.sources.length, "source", "sources") : null,
    sum.rows !== undefined ? plural(sum.rows, "row", "rows") : null,
    sum.durationMs !== undefined ? seconds(sum.durationMs) : null,
  ].filter(Boolean);
  return (
    <details className="prg-run-sum">
      <summary>
        <span className="prg-run-line">
          <span>
            {parts.length
              ? parts.join(", ")
              : plural(sum.steps, "step", "steps")}
          </span>
          {sum.recovered ? (
            <span className="prg-run-note">
              {sum.recovered === 1
                ? "One step worked on a second try"
                : `${sum.recovered} steps worked on a later try`}
            </span>
          ) : null}
          {sum.failed ? (
            <span className="prg-run-note" data-tone="bad">
              {plural(sum.failed, "step", "steps")} did not finish
            </span>
          ) : null}
        </span>
      </summary>
      {list}
      {sum.sources.length ? (
        <p className="prg-run-from">From {sum.sources.join(", ")}</p>
      ) : null}
    </details>
  );
}

const NOT_SHOWN: Record<"failed" | "refused" | "missing", string> = {
  failed: "did not arrive",
  refused: "could not be shown",
  missing: "never arrived",
};

function Place({ artifact, run, history }: { artifact: Artifact; run: RunState; history?: boolean | undefined }) {
  const figure = useRef<HTMLElement>(null);
  useCoordinated(figure, artifact.state === "hydrated" ? "artifact.hydrate" : undefined, `artifact:${artifact.id}`, `${artifact.state}:${artifact.revision ?? 0}`);
  const kind = artifact.kind ?? "part";
  const name = artifact.title ? `${kind} “${artifact.title}”` : `The ${kind}`;
  const style = {
    minHeight: artifact.layout?.minHeight,
    aspectRatio:
      artifact.state === "reserved" ? artifact.layout?.aspectRatio : undefined,
  } as CSSProperties;
  if (artifact.state === "reserved") {
    return (
      <div
        className="prg-run-place"
        data-state="reserved"
        style={style}
        aria-busy="true"
      >
        <span className="prg-run-wait">
          Getting {artifact.title ?? `the ${kind}`}
        </span>
      </div>
    );
  }
  if (artifact.state !== "hydrated") {
    const which = name.charAt(0).toUpperCase() + name.slice(1);
    return (
      <div className="prg-run-place" data-state={artifact.state} role="note">
        {which} {NOT_SHOWN[artifact.state]}
        {artifact.state === "failed" && artifact.reason
          ? `: ${artifact.reason}`
          : "."}
      </div>
    );
  }
  const lineage = artifact.lineage;
  const ws = useWorkspace();
  return (
    <figure
      ref={figure}
      className="prg-run-place"
      data-state="hydrated"
      style={{ minHeight: artifact.layout?.minHeight }}
    >
      <ParergonMessage
        key={artifact.revision}
        message={
          {
            id: `${run.runId}-${artifact.id}`,
            status: "complete",
            parts: [
              {
                type: "surface",
                id: artifact.surface!.id,
                surface: artifact.surface!,
              },
            ],
          } as never
        }
        data={artifact.data as never}
        mode="planned"
      />
      {lineage || ws ? (
        <figcaption className="prg-run-lineage">
          {lineage ? <span className="prg-run-source">{[
            lineage.source,
            lineage.asOf ? `as of ${day(lineage.asOf)}` : null,
            lineage.rowCount !== undefined
              ? plural(lineage.rowCount, "row", "rows")
              : null,
          ]
            .filter(Boolean)
            .join(", ")}</span> : null}
          {ws ? <PlaceActions runId={run.runId} artifact={artifact} history={history} /> : null}
          {lineage?.query ? (
            <details>
              <summary>Query</summary>
              <pre>
                <code>{lineage.query}</code>
              </pre>
            </details>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}

export interface ParergonRunProps {
  readonly run: RunState | undefined;
  /** The answer's prose, with `[[artifact:<id>]]` where each artifact belongs. */
  readonly text?: string;
  /** While true, a half-written anchor at the end is held back. Default: the run is live. */
  readonly streaming?: boolean;
  /** True when drawing a run restored from a snapshot: it has already happened, so nothing moves. */
  readonly history?: boolean;
}

/**
 * One answer: the work while it runs, the prose with each artifact in its place, and artifacts the
 * prose does not place after it, in the order they were first heard of.
 */
export function ParergonRun({
  run,
  text = "",
  streaming,
  history,
}: ParergonRunProps): ReactNode {
  // The run's own lines (steps, lineage, Pin and Open) wear the provider's theme, as messages do.
  const { theme, brandStyle, brandName, motion } = useParergon();
  // Nothing on the page at the first commit arrived while anyone watched: it is simply there.
  const watched = useRef({ current: false }).current;
  useEffect(() => {
    watched.current = !history;
  });
  const live = streaming ?? run?.status === "live";
  const segments = useMemo(() => splitProse(text, live), [text, live]);
  if (!run)
    return text ? <ParergonMessage message={text} mode="markdown" /> : null;
  const placed = new Set(
    segments.flatMap((s) => ("artifactId" in s ? [s.artifactId] : [])),
  );
  const rest = run.order.filter((id) => !placed.has(id));
  return (
    <LiveRun.Provider value={watched}>
    <div className="prg-message prg-run" data-parergon-theme={theme} data-parergon-brand={brandName} data-prg-motion={motion} style={brandStyle} data-status={run.status} data-history={history || undefined}>
      <Steps run={run} />
      {segments.map((segment, i) =>
        "text" in segment ? (
          segment.text.trim() ? (
            <ParergonMessage
              key={`t${i}`}
              message={
                {
                  id: `${run.runId}-t${i}`,
                  status:
                    live && i === segments.length - 1
                      ? "streaming"
                      : "complete",
                  parts: [{ type: "text", id: "t", text: segment.text }],
                } as never
              }
              mode="markdown"
            />
          ) : null
        ) : run.artifacts[segment.artifactId] ? (
          <Place
            key={segment.artifactId}
            artifact={run.artifacts[segment.artifactId]!}
            run={run}
            history={history}
          />
        ) : // An anchor to nothing the run knows is left out, not shown as brackets.
        null,
      )}
      {rest.map((id) => (
        <Place key={id} artifact={run.artifacts[id]!} run={run} history={history} />
      ))}
      {run.status === "incomplete" ||
      run.status === "error" ||
      run.status === "cancelled" ? (
        <p className="prg-run-ended" role="note">
          {run.status === "cancelled"
            ? "This answer was stopped."
            : "This answer did not finish. What arrived is shown."}
        </p>
      ) : null}
    </div>
    </LiveRun.Provider>
  );
}
