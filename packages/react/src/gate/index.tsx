"use client";
/**
 * Gated actions in React: a person sees exactly what an action would change, and only that is approved.
 * The rules are in `@parergon/core/gate`; this shows each state in plain words and passes on what is pressed.
 *
 * It decides no permission. The host's `prepare` and `execute` do, on a server that checks the plan's id,
 * its time and its key for itself: a browser can be made to send anything.
 *
 * A model may name an action the host registered and point at its input. It writes nothing on this card:
 * what will change comes only from the host's reply to `prepare`.
 */
import { canonicalStringify } from "@parergon/core";
import { createGate, emptyGate, restoreGate, type Gate, type GateHost, type GateState, type GateValue, type Plan, type PlanChange, type SavedGate } from "@parergon/core/gate";
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Alert, Lines } from "../agents/shared.js";
import { useBeforePaint } from "../arrival.js";
import { formatCell, stateOf, STATE_LABEL } from "../catalog/format.js";
import { s } from "../catalog/schema.js";
import { Icon } from "../icons.js";
import { Head, Pill, price, Quiet } from "../packs/card.js";
import { gapOf, tidy } from "../sets/shared.js";
import type { Catalog, ComponentRenderProps } from "../types.js";

export * from "@parergon/core/gate";

/* What an app registers --------------------------------------------------------------------- */

export interface GatedActionHost {
  /** What it is, in your words, before there is a plan: "Refund an order". */
  readonly label: string;
  /** Asks your server for a plan and changes nothing. `input` is what the answer pointed at: check it there. Return `{ refused }` to say why there is no plan. */
  readonly prepare: (input: unknown) => unknown;
  /** Sends the plan's id and its key to your server. Return what the server said; a throw means that it is not known. */
  readonly execute: GateHost["execute"];
  /** The reader said no. */
  readonly decline?: GateHost["decline"];
  /** What a plan for this input rests on as things are now, as your page knows them. When it differs from the plan's, the plan falls at once. */
  readonly fingerprint?: (input: unknown) => string | undefined;
  /** How long to wait for an answer from either. Default 30 000 ms. */
  readonly timeoutMs?: number;
}
export type GatedActions = { readonly [name: string]: GatedActionHost };

export interface GateSettings {
  readonly timeoutMs?: number;
  readonly initial?: GateState;
  readonly save?: (saved: SavedGate | undefined) => void;
  readonly onProblem?: (problem: string) => void;
}

/** A gate with the browser's clock, timers and random ids. */
export const browserGate = (host: GateHost, settings: GateSettings = {}): Gate =>
  createGate(host, {
    now: Date.now,
    newId: () => [...crypto.getRandomValues(new Uint32Array(4))].map((n) => n.toString(16).padStart(8, "0")).join(""),
    later: (wake, ms) => {
      const timer = setTimeout(wake, ms);
      return () => clearTimeout(timer);
    },
    ...settings,
  });

const NEW = emptyGate();
/** The state of a gate. If you draw it yourself, call `gate.shown(plan.id)` once the whole plan is on the page. */
export const useGate = (gate: Gate): GateState => useSyncExternalStore(gate.subscribe, gate.getState, () => NEW);

/** Where approvals under way are kept, so that a reload does not forget them: `sessionStorage` fits. */
export type GateStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

type Find = (name: string, input: unknown, scope: string) => { readonly gate: Gate; readonly action: GatedActionHost; readonly id: string } | undefined;
const Gates = createContext<Find>(() => undefined);

export interface GateProviderProps {
  readonly children?: ReactNode;
  readonly actions: GatedActions;
  /** It holds the plan of an approval that was sent, so give it only where that may be kept. Without it a reload forgets that one was. */
  readonly storage?: GateStorage;
  /** Something your server sent could not be used. It names a field and never a value. */
  readonly onProblem?: (action: string, problem: string) => void;
}

/**
 * Registers gated actions, and keeps one gate for each action on each input in a message. Two cards for the
 * same thing share it, and one that leaves the page and comes back finds it as it was.
 */
export function GateProvider({ children, actions, storage, onProblem }: GateProviderProps) {
  const latest = useRef({ actions, storage, onProblem });
  useEffect(() => {
    latest.current = { actions, storage, onProblem };
  });
  const [gates] = useState(() => new Map<string, Gate>());
  // A new function whenever the actions are new, so that cards read fingerprints again.
  const find = useMemo<Find>(
    () => (name, input, scope) => {
      const action = Object.hasOwn(actions, name) ? actions[name]! : undefined;
      if (!action || input === undefined || input === null) return undefined;
      const id = canonicalStringify([scope, name, input]);
      let gate = gates.get(id);
      if (!gate) {
        const now = () => latest.current.actions[name] ?? action;
        const at = `parergon.gate:${id}`;
        gate = browserGate(
          { prepare: () => now().prepare(input), execute: (request) => now().execute(request), decline: (planId) => now().decline?.(planId) },
          {
            ...(action.timeoutMs === undefined ? {} : { timeoutMs: action.timeoutMs }),
            initial: kept(storage, at),
            save: (saved) => (saved ? latest.current.storage?.setItem(at, JSON.stringify(saved)) : latest.current.storage?.removeItem(at)),
            onProblem: (problem) => latest.current.onProblem?.(name, problem),
          },
        );
        gates.set(id, gate);
      }
      return { gate, action, id };
    },
    [actions, storage, gates],
  );
  return <Gates.Provider value={find}>{children}</Gates.Provider>;
}

function kept(storage: GateStorage | undefined, at: string): GateState {
  try {
    return restoreGate(JSON.parse(storage?.getItem(at) ?? "null"), Date.now());
  } catch {
    return emptyGate(Date.now());
  }
}

/* The card ---------------------------------------------------------------------------------- */

export interface GatedActionProps {
  /** The name of a registered action. */
  readonly action: string;
  readonly input: unknown;
  /** Cards for one action on one input in one scope are the same request. In an answer it is the message. */
  readonly scope?: string;
}

/** Shows a registered action on an input, from the plan to how it ended. For use in your own page; an answer uses `gateCatalog`. */
export function GatedAction({ action, input, scope = "" }: GatedActionProps) {
  const wanted = useContext(Gates)(action, input, scope);
  const [held, hold] = useState(wanted);
  // An approval that was sent stays in view until its reader has seen how it ended, whatever the card points at by then.
  const status = useSyncExternalStore(held?.gate.subscribe ?? NEVER, () => held?.gate.getState().status, () => "idle" as const);
  const sent = held?.gate.getState().attempt !== undefined && (status === "executing" || status === "unknown" || status === "done" || status === "failed");
  const [moved, move] = useState(false);
  const other = wanted?.id !== held?.id;
  if (other && !sent) {
    hold(wanted);
    // What was being read is gone, and the reader is told so.
    move(held !== undefined && status !== "idle");
  }
  const now = other && sent ? held : wanted;
  if (!now) return <Unavailable>This action is not available.</Unavailable>;
  return (
    <GateCard
      gate={now.gate}
      label={now.action.label}
      fingerprint={now === wanted ? now.action.fingerprint?.(input) : undefined}
      moved={moved}
      {...(other && sent && wanted && (status === "done" || status === "failed") ? { onNext: () => hold(wanted) } : {})}
    />
  );
}
const NEVER = () => () => {};
const Unavailable = ({ children }: { readonly children: ReactNode }) => (
  <section className="prg-x prg-o">
    <p className="prg-value-state">{children}</p>
  </section>
);

type Tone = "good" | "bad" | "warn";
const PILL: Partial<Record<GateState["status"], readonly [string, Tone?]>> = {
  ready: ["Needs an answer", "warn"],
  executing: ["Sent"],
  done: ["Done", "good"],
  unknown: ["Not known", "warn"],
  expired: ["Ran out of time"],
  changed: ["Out of date", "warn"],
  declined: ["Declined"],
};
const MARK = { good: "success", bad: "danger", warn: "warning" } as const;

const listed = (names: readonly string[]) => (names.length > 4 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]!}` : names[0]!);

/** What differs between the plan on show and the one its reader saw before it. */
function news(plan: Plan, previous: Plan) {
  const same = (a: unknown, b: unknown) => canonicalStringify(a ?? null) === canonicalStringify(b ?? null);
  const rows = new Set(plan.changes.filter((c) => !previous.changes.some((p) => same(p, c))));
  const fields = [...rows].map((c) => c.field);
  const gone = previous.changes.filter((p) => !plan.changes.some((c) => c.field === p.field)).map((p) => `${p.field} (no longer there)`);
  const names = [
    ...(same(plan.title, previous.title) ? [] : ["what is done"]),
    ...(same(plan.target, previous.target) ? [] : ["what it acts on"]),
    ...new Set([...fields, ...gone]),
    ...(same(plan.effects, previous.effects) ? [] : ["what else it does"]),
    ...(same(plan.undo, previous.undo) ? [] : ["whether it can be undone"]),
  ];
  return { rows, names };
}

/** Where things stand, in words. The one place a change of state is announced from. */
function words(state: GateState, short: boolean, moved: boolean, fresh: ReturnType<typeof news> | undefined): { readonly say: string; readonly tone?: Tone } {
  const { status, said, during } = state;
  switch (status) {
    case "idle":
      return { say: `${moved ? "This is about something else now, so it starts again. " : ""}You see what would change first. Nothing happens until you approve it.` };
    case "preparing":
      return { say: "Working out what would change." };
    case "ready":
      if (short) return { say: "Less than a minute left to answer. After that you can ask for a new plan.", tone: "warn" };
      if (!fresh) return { say: "Nothing has been done yet." };
      return fresh.names.length > 0 ? { say: `This is a new plan. Different from the last one: ${listed(fresh.names)}.`, tone: "warn" } : { say: "This is a new plan. It says the same as the last one." };
    case "expired":
      return { say: "This plan ran out of time. Nothing was done." };
    case "changed":
      return { say: `${said ? `${said.replace(/[.\s]+$/, "")}. ` : "Something this rests on has changed. "}Nothing was done. Look at a new plan before you answer.`, tone: "warn" };
    case "executing":
      return { say: (state.attempt?.tries ?? 1) > 1 ? "Your approval was sent again. Waiting for an answer." : "Your approval was sent. Waiting for an answer." };
    case "done":
      return { say: said ?? "It was done.", tone: "good" };
    case "failed":
      return during === "prepare" ? { say: `${said ?? "The plan could not be shown."} Nothing was done.`, tone: "bad" } : { say: `It was not done${said ? `: ${said}` : "."}`, tone: "bad" };
    case "unknown":
      return { say: "No answer came back, so it is not known whether this was done. Sending it again uses the same number, so that it can be recognised and not done twice.", tone: "warn" };
    case "declined":
      return { say: "You declined. Nothing was done." };
  }
}

/** How long is left, in words that change seldom enough to read. */
function useLeft(state: GateState): { readonly text: string | undefined; readonly short: boolean } {
  const { deadline } = state;
  const running = state.status === "ready" && deadline !== undefined;
  const count = () => (running ? Math.max(0, Math.floor((deadline - Date.now()) / 60_000)) : -1);
  const [minutes, set] = useState(count);
  useEffect(() => {
    set(count);
    if (!running) return;
    const timer = setInterval(() => set(count), 1_000);
    return () => clearInterval(timer);
  }, [running, deadline]);
  if (!running || minutes < 0) return { text: undefined, short: false };
  const [n, unit] = minutes >= 2880 ? [Math.floor(minutes / 1440), "day"] : minutes >= 120 ? [Math.floor(minutes / 60), "hour"] : [minutes, "minute"];
  return { text: minutes < 1 ? undefined : `You have about ${n} ${unit}${n === 1 ? "" : "s"} to answer.`, short: minutes < 1 };
}

export interface GateCardProps {
  readonly gate: Gate;
  readonly label: string;
  /** What a plan rests on, as things are now. */
  readonly fingerprint?: string | undefined;
  /** It was about something else a moment ago. */
  readonly moved?: boolean;
  /** Leads on to what the card points at by now, once this has ended. */
  readonly onNext?: () => void;
}

/** One gate, drawn. Put it inside an answer, or in an element with the class `prg-message`. */
export function GateCard({ gate, label, fingerprint, moved = false, onNext }: GateCardProps) {
  const state = useGate(gate);
  const { status, plan, previous } = state;
  const id = `prg${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const box = useRef<HTMLElement>(null);
  const had = useRef(false);
  const left = useLeft(state);

  useEffect(() => {
    if (fingerprint !== undefined) gate.inputs(fingerprint);
  }, [gate, fingerprint]);
  // Once it is on the page, and not when it is on its way there.
  useEffect(() => {
    if (status === "ready") gate.shown(plan!.id);
  }, [gate, status, plan]);
  // The button that had the keyboard may be about to go. Focus moves to the card and not to the next button,
  // so that a key held or pressed twice cannot answer what was not read.
  had.current = typeof document !== "undefined" && (box.current?.contains(document.activeElement) ?? false);
  useBeforePaint(() => {
    if (had.current && !box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true });
  });

  const fresh = useMemo(() => (status === "ready" && plan && previous ? news(plan, previous) : undefined), [status, plan, previous]);
  const { say, tone } = words(state, left.short, moved, fresh);
  const pill = status === "failed" && state.during === "execute" ? (["Not done", "bad"] as const) : PILL[status];
  const over = status === "expired" || status === "changed" || status === "declined" || status === "failed";
  const heading = status === "ready" ? "What will change" : over && !state.attempt ? "What it would have changed" : "What you approved";
  const ask = { idle: "Show what would change", preparing: "Working it out", expired: "Get a new plan", changed: "Get a new plan", declined: "Look at it again", failed: state.during === "prepare" ? "Try again" : "Get a new plan" }[status as string];
  const off = status !== "ready" || !state.open;

  return (
    <section ref={box} tabIndex={-1} className="prg-x prg-o prg-gate" data-status={status} aria-labelledby={`${id}-h`}>
      <Head id={id} name={plan?.title ?? label} under={plan?.target} aside={pill ? <Pill tone={pill[1]}>{pill[0]}</Pill> : null} />
      <div className="prg-g-said" role="status" data-tone={tone}>
        {tone ? <Icon name={MARK[tone]} /> : null}
        <span>
          <bdi>{say}</bdi>
        </span>
      </div>
      {plan ? (
        <div key={plan.id} className="prg-g-plan" data-over={over || undefined}>
          {plan.changes.length > 0 ? (
            <div className="prg-g-part">
              <h4>{heading}</h4>
              <dl className="prg-a-diff">
                {plan.changes.map((c, i) => (
                  <Change key={i} of={c} fresh={fresh?.rows.has(c) ?? false} />
                ))}
              </dl>
            </div>
          ) : null}
          <Lines name={plan.changes.length > 0 ? "What else it does" : "What it does"} of={plan.effects} />
          {status === "ready" || status === "executing" || status === "unknown" ? (
            plan.undo === false ? (
              <Alert>
                <bdi>This cannot be undone.</bdi>
              </Alert>
            ) : (
              <Quiet>{plan.undo ? "This can be undone." : "It does not say whether this can be undone."}</Quiet>
            )
          ) : null}
          {left.text ? <Quiet>{left.text}</Quiet> : null}
        </div>
      ) : null}
      {status === "done" && !onNext ? null : (
        <div className="prg-o-foot prg-a-answers">
          {status === "ready" || status === "executing" ? (
            <>
              {/* Keys, so that a button with the keyboard on it never turns into this one. */}
              <button key="approve" type="button" className="prg-button" data-variant="primary" aria-disabled={off || undefined} onClick={() => gate.approve(plan!.id)}>
                Approve
              </button>
              <button key="decline" type="button" className="prg-button" data-variant="secondary" aria-disabled={status !== "ready" || undefined} onClick={gate.decline}>
                Decline
              </button>
            </>
          ) : status === "unknown" ? (
            <button key="retry" type="button" className="prg-button" data-variant="primary" onClick={gate.retry}>
              Send it again
            </button>
          ) : ask ? (
            <button key="ask" type="button" className="prg-button" data-variant={status === "declined" ? "secondary" : "primary"} aria-disabled={status === "preparing" || undefined} onClick={gate.prepare}>
              {ask}
            </button>
          ) : null}
          {onNext ? (
            <button key="next" type="button" className="prg-button" data-variant="secondary" onClick={onNext}>
              Go on to the next one
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}

const shown = (v: GateValue, unit: string | undefined) => (typeof v === "number" ? price(v, unit) : [formatCell(v), unit].filter(Boolean).join(" "));

function Change({ of: { field, before, after, unit }, fresh }: { readonly of: PlanChange; readonly fresh: boolean }) {
  const [was, will] = [before, after].map((v) => (v === undefined ? undefined : shown(v, unit)));
  const by = typeof before === "number" && typeof after === "number" ? tidy(after - before) : 0;
  const part = (Tag: "del" | "ins", value: string | undefined) =>
    value === undefined ? null : (
      <Tag>
        <span className="prg-sr">{Tag === "del" ? "Before: " : "After: "}</span>
        <bdi>{value}</bdi>
      </Tag>
    );
  const note = before === undefined ? "New" : after === undefined ? "Removed" : before === after ? undefined : by !== 0 ? `${by > 0 ? "+" : ""}${price(...gapOf(by, unit))}` : was!.replace(/\s+/g, " ").trim() === will!.replace(/\s+/g, " ").trim() ? "These look the same and are not" : undefined;
  return (
    <div>
      <dt>
        <bdi>{field}</bdi>
        {fresh ? <span className="prg-g-new">Different</span> : null}
      </dt>
      <dd>
        {before !== undefined && before === after ? (
          <span>
            <bdi>{`${will!}, unchanged`}</bdi>
          </span>
        ) : (
          <>
            {part("del", was)}
            {part("ins", will)}
            {note ? <small>{note}</small> : null}
          </>
        )}
      </dd>
    </div>
  );
}

/* In an answer ------------------------------------------------------------------------------ */

const inAnswer = ({ props, node }: ComponentRenderProps<{ readonly action: string; readonly input?: unknown }>) => {
  const state = stateOf(node, "/input");
  if (state !== "present") return <Unavailable>{STATE_LABEL[state]}</Unavailable>;
  // Preparing with part of the input would be preparing something else.
  if (node.bindings.some((b) => b.propPointer.startsWith("/input") && (b.withheld?.length ?? 0) > 0)) return <Unavailable>Part of what this acts on is withheld or still loading.</Unavailable>;
  // The key is message/surface/node/type: everything before the last three is the message.
  return <GatedAction action={props.action} input={props.input} scope={node.stateKey.split("/").slice(0, -3).join("/")} />;
};

/**
 * The component an answer uses, for the actions you registered: `{ ...defaultCatalog, ...gateCatalog(actions) }`.
 * Make it once, outside your components. A name that is not among them is refused as the answer is checked.
 */
export function gateCatalog(actions: { readonly [name: string]: Pick<GatedActionHost, "label"> }): Catalog {
  const names = Object.keys(actions);
  return Object.freeze({
    GatedAction: {
      definition: {
        type: "GatedAction",
        role: "interactive",
        description: `Lets the reader see exactly what an action of the app would change, and then approve or decline it. The app writes everything on it. action: ${names.map((n) => `${n} (${actions[n]!.label})`).join(", ")}. input: where the thing it acts on is, a path. Do not say what will change or that anything was done.`,
        props: s.object({ action: s.literal(...names), input: s.any().optional() }),
        bindable: ["input"],
        requiresBinding: ["input"],
      },
      component: inAnswer as never,
      fallbackText: () => "An action that needs your approval",
    },
  });
}
