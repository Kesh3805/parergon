"use client";
/**
 * Runs in React (ADR-039): an answer whose artifacts have places before they have data, whose steps
 * are shown while they run and folded into one line when they are done, and whose prose points at
 * its artifacts with `[[artifact:<id>]]`. Loaded on its own, so the first load does not grow.
 */
import {
  endWords,
  lineageLine,
  placeWords,
  runLine,
  splitProse,
  STEP_WORD,
  stepNote,
  type Artifact,
  type RunState,
  type RunStore,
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

export { ParergonWorkspace, useWorkspace, type ParergonWorkspaceProps } from "./workspace.js";

export * from "@parergon/core/runs";

export function useRun(store: RunStore): RunState | undefined {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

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
  return (
    <li ref={row} className="prg-run-step" data-status={step.status}>
      <span ref={mark} className="prg-run-mark" aria-hidden="true" />
      <span className="prg-run-label">{step.label}</span>
      <small>
        <span className="prg-sr">{STEP_WORD[step.status]}. </span>
        {stepNote(step)}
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
  const sum = runLine(run);
  return (
    <details className="prg-run-sum">
      <summary>
        <span className="prg-run-line">
          <span>{sum.line}</span>
          {sum.recovered ? <span className="prg-run-note">{sum.recovered}</span> : null}
          {sum.failed ? (
            <span className="prg-run-note" data-tone="bad">
              {sum.failed}
            </span>
          ) : null}
        </span>
      </summary>
      {list}
      {sum.from ? <p className="prg-run-from">{sum.from}</p> : null}
    </details>
  );
}

function Place({ artifact, run, history }: { artifact: Artifact; run: RunState; history?: boolean | undefined }) {
  const ws = useWorkspace();
  const figure = useRef<HTMLElement>(null);
  useCoordinated(figure, artifact.state === "hydrated" ? "artifact.hydrate" : undefined, `artifact:${artifact.id}`, `${artifact.state}:${artifact.revision ?? 0}`);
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
        <span className="prg-run-wait">{placeWords(artifact)}</span>
      </div>
    );
  }
  if (artifact.state !== "hydrated") {
    return (
      <div className="prg-run-place" data-state={artifact.state} role="note">
        {placeWords(artifact)}
      </div>
    );
  }
  const lineage = artifact.lineage;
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
          {lineage ? <span className="prg-run-source">{lineageLine(lineage)}</span> : null}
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
  const ended = endWords(run);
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
      {ended ? (
        <p className="prg-run-ended" role="note">
          {ended}
        </p>
      ) : null}
    </div>
    </LiveRun.Provider>
  );
}
