/**
 * Gate: an action that is prepared, read by a person, and only then carried out.
 *
 * The host PREPARES an action and returns a plan: an id, what will change, how long it stands, and a
 * fingerprint of what it rests on. A person reads that plan. EXECUTE carries that plan's id and one
 * idempotency key, and nothing else: what runs is what the server kept under that id.
 *
 * This runs in a browser, so it can keep an honest page from sending the wrong thing and cannot stop
 * a dishonest one. THE SERVER MUST CHECK FOR ITSELF, in this order: has this key been answered (then
 * give the same answer), may this person do it, is the plan id one it made for them, is it in time,
 * is what it rests on unchanged. A gate decides no permission.
 *
 * `reduceGate` is pure: (state, event, config) → state and at most one command, with the time and new
 * ids taken from the config. `createGate` runs the commands and wakes it when time matters.
 *
 * Invariants (each one has a test in test/gate.test.ts):
 *  G1  Execute is only commanded by an approval that names the plan on show, after that plan was
 *      reported shown and stood there for `dwellMs`. One approval commands it once.
 *  G2  A plan never changes under its reader: it is copied and frozen as it arrives, and a second plan
 *      with a known id and other contents is refused.
 *  G3  A reply counts only for the request it answers. An earlier prepare, or another key, changes nothing.
 *  G4  A plan past its time, or resting on something that has changed, can never be approved again. A
 *      new one has to be prepared and shown first.
 *  G5  One approval has one key, and every retry sends the same key with the same plan. No plan is
 *      ever sent under two keys, and no key with two plans.
 *  G6  While it is not known whether an approval went through, nothing new can be prepared or approved.
 *      Only the host's word or a retry of that same approval leads on.
 *  G7  Only the host's word says that it was done or was not. Silence, an error or a reply that cannot
 *      be read means "not known", never "failed".
 *  G8  What prepare returns is checked, and a plan with a part that has no place on show is refused:
 *      nobody agrees to what they were not shown.
 *  G9  A saved gate comes back with an approval that was under way as "not known", under its own key,
 *      and never with a plan that could be approved unread.
 */
import { structuralEqual } from "../json/equal.js";
import { hasOwn, isPlainObject } from "../protocol/guards.js";

/* What the host says ------------------------------------------------------------------------ */

export * from "./words.js";

export type GateValue = string | number | boolean;

/** One thing that would change. Leave `before` out for something new, `after` for something taken away. */
export interface PlanChange {
  readonly field: string;
  readonly before?: GateValue;
  readonly after?: GateValue;
  /** A currency, "%", or a word for the unit. */
  readonly unit?: string;
}

export interface Plan {
  /** The server's id for exactly this plan. A plan with other contents needs another id. */
  readonly id: string;
  /** What would be done, in the host's words: "Refund order FH-20418". */
  readonly title: string;
  /** What or whom it acts on. */
  readonly target?: string;
  readonly changes: readonly PlanChange[];
  /** What else follows from it, a line for each. */
  readonly effects?: readonly string[];
  /** Whether it can be undone afterwards. Left out, the reader is told that it is not said. */
  readonly undo?: boolean;
  /** Stands for the state of everything the plan was worked out from. Opaque here. */
  readonly fingerprint: string;
  /** The server's time as it sent this reply, ISO 8601. Only the span to `expiresAt` is used, so a wrong clock on this side does not matter. */
  readonly sentAt: string;
  /** When the server stops taking it, by the same clock. */
  readonly expiresAt: string;
}

/** What prepare returns: a plan, or why there is none, in words for the reader. */
export type PrepareReply = Plan | { readonly refused: string };

export type ExecuteReply =
  | { readonly status: "done"; readonly message?: string }
  /** It did not happen, and under this key it never will. For anything less certain say "unknown". */
  | { readonly status: "failed"; readonly reason?: string }
  /** What the plan rests on is no longer so. Nothing was done. */
  | { readonly status: "changed"; readonly reason?: string }
  /** It came too late. Nothing was done. */
  | { readonly status: "expired" }
  /** Still under way, or not known. */
  | { readonly status: "unknown" };

/** All that is sent to carry out a plan. What to do is what the server kept under `planId`. */
export interface ExecuteRequest {
  readonly planId: string;
  readonly fingerprint: string;
  /** The idempotency key: the same for every try of one approval. */
  readonly key: string;
  /** From 1. */
  readonly try: number;
}

/* State ------------------------------------------------------------------------------------- */

export type GateStatus = "idle" | "preparing" | "ready" | "expired" | "changed" | "executing" | "done" | "failed" | "unknown" | "declined";

export interface GateAttempt {
  readonly planId: string;
  readonly key: string;
  readonly tries: number;
}

export interface GateState {
  readonly status: GateStatus;
  /** When it came to this status, by this side's clock. */
  readonly since: number;
  /** The plan on show. */
  readonly plan?: Plan;
  /** When it stops standing, by this side's clock. */
  readonly deadline?: number;
  /** When it was first reported to be on show. */
  readonly shownAt?: number;
  /** Whether it can be approved: it has been on show long enough to have been read, not just hit. */
  readonly open: boolean;
  /** The last plan the reader saw before this one, so that the difference can be pointed out. */
  readonly previous?: Plan;
  /** The approval that was sent, for as long as this plan is on show. */
  readonly attempt?: GateAttempt;
  /** The host's words about how it ended. */
  readonly said?: string;
  /** What failed: getting a plan, or carrying it out. */
  readonly during?: "prepare" | "execute";
  /** The fingerprint the host last gave for things as they are now. */
  readonly inputs?: string;
  /** How many plans were asked for. A reply to an earlier request is not used. */
  readonly request: number;
  /** Every plan received, with the key it was sent under if it was. */
  readonly history: readonly { readonly plan: Plan; readonly key?: string }[];
}

export type GateEvent =
  /** Asks the host for a plan. */
  | { readonly type: "prepare" }
  /** What came of that. `undefined` when nothing did. */
  | { readonly type: "prepared"; readonly request: number; readonly reply: unknown }
  /** The plan is on the reader's page. */
  | { readonly type: "shown"; readonly planId: string }
  /** The fingerprint of things as they are now. */
  | { readonly type: "inputs"; readonly fingerprint: string }
  /** The reader pressed Approve beneath this plan. */
  | { readonly type: "approve"; readonly planId: string }
  | { readonly type: "decline" }
  /** Sends the same approval again. */
  | { readonly type: "retry"; readonly key: string }
  /** What came of a try. `undefined` when nothing did. */
  | { readonly type: "settled"; readonly key: string; readonly try: number; readonly reply: unknown }
  /** Time has passed. */
  | { readonly type: "tick" };

export type GateCommand =
  | { readonly type: "prepare"; readonly request: number }
  | ({ readonly type: "execute" } & ExecuteRequest)
  | { readonly type: "decline"; readonly planId: string };

export interface GateConfig {
  /** Milliseconds, by this side's clock. */
  readonly now: () => number;
  /** A key nobody has used and nobody can guess. */
  readonly newId: () => string;
  /** How long a plan stands on show before it can be approved, so that a second press meant for the last button does nothing. Default 600. */
  readonly dwellMs?: number;
  /** How long to wait for a plan, and for word of an approval. Default 30 000. */
  readonly timeoutMs?: number;
}

export interface GateResult {
  readonly state: GateState;
  readonly command?: GateCommand;
  /** Why something the host sent was not used. It names a field and never a value (threat model T7). */
  readonly problem?: string;
}

const DWELL = 600;
const TIMEOUT = 30_000;

export const emptyGate = (now = 0): GateState => ({ status: "idle", since: now, open: false, request: 0, history: [] });

/* Checking a plan --------------------------------------------------------------------------- */

const MAX_CHANGES = 100;
const words = (v: unknown, max: number): v is string => typeof v === "string" && v.trim() !== "" && v.length <= max;
const isValue = (v: unknown): v is GateValue => typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v)) || words(v, 2_000);
const PLAN = ["id", "title", "target", "changes", "effects", "undo", "fingerprint", "sentAt", "expiresAt"];
const CHANGE = ["field", "before", "after", "unit"];
/** A key with no value is as good as absent, as JSON has it. */
const given = (o: Record<string, unknown>, key: string) => hasOwn(o, key) && o[key] !== undefined;
const strange = (o: Record<string, unknown>, known: readonly string[]) => Object.keys(o).some((k) => o[k] !== undefined && !known.includes(k));

/** Reads a plan into a copy of its own that nothing can change. The reason names a field, never a value. */
export function parsePlan(value: unknown): { readonly ok: true; readonly plan: Plan } | { readonly ok: false; readonly reason: string } {
  const no = (reason: string) => ({ ok: false as const, reason });
  if (!isPlainObject(value)) return no("not an object");
  if (strange(value, PLAN)) return no("a field that would not be shown");
  if (!words(value["id"], 200)) return no("id");
  if (!words(value["title"], 300)) return no("title");
  if (given(value, "target") && !words(value["target"], 300)) return no("target");
  if (!words(value["fingerprint"], 500)) return no("fingerprint");
  if (given(value, "undo") && typeof value["undo"] !== "boolean") return no("undo");
  const [sentAt, expiresAt] = [value["sentAt"], value["expiresAt"]];
  if (!words(sentAt, 64) || !Number.isFinite(Date.parse(sentAt))) return no("sentAt");
  if (!words(expiresAt, 64) || !Number.isFinite(Date.parse(expiresAt))) return no("expiresAt");
  const lines: unknown = given(value, "effects") ? value["effects"] : [];
  if (!Array.isArray(lines) || lines.length > MAX_CHANGES || !lines.every((l) => words(l, 500))) return no("effects");
  const rows = value["changes"];
  if (!Array.isArray(rows) || rows.length > MAX_CHANGES) return no("changes");
  if (rows.length + lines.length === 0) return no("nothing it would do");
  const changes: PlanChange[] = [];
  for (const row of rows as unknown[]) {
    if (!isPlainObject(row) || strange(row, CHANGE) || !words(row["field"], 200)) return no("changes");
    const [before, after, unit] = [row["before"], row["after"], row["unit"]];
    if (before === undefined && after === undefined) return no("changes");
    if ((before !== undefined && !isValue(before)) || (after !== undefined && !isValue(after)) || (unit !== undefined && !words(unit, 40))) return no("changes");
    changes.push(Object.freeze({ field: row["field"], ...(before !== undefined ? { before } : {}), ...(after !== undefined ? { after } : {}), ...(unit !== undefined ? { unit } : {}) }));
  }
  return {
    ok: true,
    plan: Object.freeze({
      id: value["id"],
      title: value["title"],
      ...(given(value, "target") ? { target: value["target"] as string } : {}),
      changes: Object.freeze(changes),
      ...(lines.length > 0 ? { effects: Object.freeze([...(lines as string[])]) } : {}),
      ...(given(value, "undo") ? { undo: value["undo"] as boolean } : {}),
      fingerprint: value["fingerprint"],
      sentAt,
      expiresAt,
    }),
  };
}

/** What a plan says to its reader. The rest, its id and its times, differs between two plans that say the same. */
const contents = ({ title, target, changes, effects, undo, fingerprint }: Plan) => ({ title, target, changes, effects, undo, fingerprint });

/* The machine ------------------------------------------------------------------------------- */

/** The next moment at which time alone changes something, or undefined when it never does. */
export function nextWake(state: GateState, config: Pick<GateConfig, "dwellMs" | "timeoutMs">): number | undefined {
  if (state.status === "preparing" || state.status === "executing") return state.since + (config.timeoutMs ?? TIMEOUT);
  if (state.status !== "ready") return undefined;
  const opens = !state.open && state.shownAt !== undefined ? state.shownAt + (config.dwellMs ?? DWELL) : Infinity;
  return Math.min(opens, state.deadline!);
}

/** What time alone has done by now. */
function passed(state: GateState, now: number, config: GateConfig): GateState {
  const at = nextWake(state, config);
  if (at === undefined || now < at) return state;
  if (state.status === "preparing") return { ...state, status: "failed", during: "prepare", since: now };
  if (state.status === "executing") return { ...state, status: "unknown", since: now };
  if (now >= state.deadline!) return { ...state, status: "expired", since: now, open: false };
  return { ...state, open: true };
}

const without = ({ plan: _p, deadline: _d, shownAt: _s, attempt: _a, said: _w, during: _u, ...rest }: GateState): GateState => ({ ...rest, open: false });
const said = (reply: Record<string, unknown>, key: string) => (words(reply[key], 500) ? { said: reply[key] } : {});

export function reduceGate(before: GateState, event: GateEvent, config: GateConfig): GateResult {
  const now = config.now();
  // Time first: an approval that comes a moment too late finds the plan expired.
  const state = passed(before, now, config);
  const same: GateResult = { state };
  const to = (status: GateStatus, more: Partial<GateState> = {}): GateState => ({ ...state, status, since: now, open: false, ...more });

  switch (event.type) {
    case "tick":
      return same;

    case "prepare": {
      if (!["idle", "expired", "changed", "failed", "declined"].includes(state.status)) return same;
      const request = state.request + 1;
      const previous = state.shownAt !== undefined ? state.plan : state.previous;
      return { state: { ...without(state), status: "preparing", since: now, request, ...(previous ? { previous } : {}) }, command: { type: "prepare", request } };
    }

    case "prepared": {
      if (state.status !== "preparing" || event.request !== state.request) return same;
      const { reply } = event;
      if (isPlainObject(reply) && hasOwn(reply, "refused")) return { state: to("failed", { during: "prepare", ...said(reply, "refused") }) };
      const read = parsePlan(reply);
      if (!read.ok) return { state: to("failed", { during: "prepare" }), ...(reply === undefined ? {} : { problem: `plan: ${read.reason}` }) };
      const { plan } = read;
      const known = state.history.find((h) => h.plan.id === plan.id);
      if (known && (known.key !== undefined || !structuralEqual(contents(known.plan), contents(plan))))
        return { state: to("failed", { during: "prepare" }), problem: known.key !== undefined ? "plan: an id that was already sent" : "plan: a known id with other contents" };
      const history = known ? state.history : [...state.history, { plan }];
      // From when it was asked for, so that the wait for it is not added to its life.
      const deadline = state.since + (Date.parse(plan.expiresAt) - Date.parse(plan.sentAt));
      const status = state.inputs !== undefined && state.inputs !== plan.fingerprint ? "changed" : now >= deadline ? "expired" : "ready";
      return { state: to(status, { plan, deadline, history }) };
    }

    case "shown":
      if (state.status !== "ready" || state.plan!.id !== event.planId || state.shownAt !== undefined) return same;
      return { state: passed({ ...state, shownAt: now }, now, config) };

    case "inputs": {
      if (state.inputs === event.fingerprint) return same;
      const next = { ...state, inputs: event.fingerprint };
      // Once sent, the server is the one to say whether it still held.
      return { state: state.status === "ready" && state.plan!.fingerprint !== event.fingerprint ? { ...next, status: "changed", since: now, open: false } : next };
    }

    case "approve": {
      if (state.status !== "ready" || !state.open || state.plan!.id !== event.planId) return same;
      const plan = state.plan!;
      const key = config.newId();
      if (!words(key, 200) || state.history.some((h) => h.key === key)) return { state, problem: "newId: not a new id" };
      const history = state.history.map((h) => (h.plan.id === plan.id ? { ...h, key } : h));
      return { state: to("executing", { attempt: { planId: plan.id, key, tries: 1 }, history }), command: { type: "execute", planId: plan.id, fingerprint: plan.fingerprint, key, try: 1 } };
    }

    case "decline":
      if (!["preparing", "ready", "expired", "changed"].includes(state.status)) return same;
      return { state: to("declined"), ...(state.plan ? { command: { type: "decline", planId: state.plan.id } } : {}) };

    case "retry": {
      const { attempt } = state;
      if (state.status !== "unknown" || attempt?.key !== event.key) return same;
      const tries = attempt.tries + 1;
      return { state: to("executing", { attempt: { ...attempt, tries } }), command: { type: "execute", planId: attempt.planId, fingerprint: state.plan!.fingerprint, key: attempt.key, try: tries } };
    }

    case "settled": {
      const { attempt } = state;
      if (attempt?.key !== event.key || state.status === "done") return same;
      const reply = isPlainObject(event.reply) ? event.reply : {};
      // Word that it was done is news whenever it comes: a server may have called a slow try failed too soon.
      if (reply["status"] === "done") return { state: { ...without(to("done")), plan: state.plan!, attempt, ...said(reply, "message") } };
      if (state.status !== "executing" && state.status !== "unknown") return same;
      switch (reply["status"]) {
        case "failed":
          return { state: to("failed", { during: "execute", ...said(reply, "reason") }) };
        case "changed":
          return { state: to("changed", said(reply, "reason")) };
        case "expired":
          return { state: to("expired") };
        default: {
          const problem = event.reply === undefined || reply["status"] === "unknown" ? {} : { problem: "execute: a reply that cannot be read" };
          // An earlier try that came to nothing says nothing about the one under way.
          return { state: state.status === "executing" && event.try === attempt.tries ? to("unknown") : state, ...problem };
        }
      }
    }
  }
}

/* Across a reload --------------------------------------------------------------------------- */

export interface SavedGate {
  readonly v: 1;
  readonly status: "unknown" | "done";
  readonly plan: Plan;
  readonly key: string;
  readonly tries: number;
  readonly said?: string;
}

/**
 * What has to outlive the page: an approval that was sent. Without it a reload would forget the key, and
 * doing it "again" would be doing it twice. Anything else is prepared anew, and gives undefined. It holds
 * the plan, so keep it where the plan's contents may be kept.
 */
export function saveGate({ status, plan, attempt, said: message }: GateState): SavedGate | undefined {
  if (!plan || !attempt || (status !== "executing" && status !== "unknown" && status !== "done")) return undefined;
  return { v: 1, status: status === "done" ? "done" : "unknown", plan, key: attempt.key, tries: attempt.tries, ...(status === "done" && message !== undefined ? { said: message } : {}) };
}

/** The gate that was saved, checked again, or a new one when there is nothing that can be read. */
export function restoreGate(value: unknown, now: number): GateState {
  const empty = emptyGate(now);
  if (!isPlainObject(value) || value["v"] !== 1 || (value["status"] !== "unknown" && value["status"] !== "done")) return empty;
  const read = parsePlan(value["plan"]);
  const { key, tries } = value;
  if (!read.ok || !words(key, 200) || typeof tries !== "number" || !Number.isSafeInteger(tries) || tries < 1) return empty;
  const { plan } = read;
  return { ...empty, status: value["status"], plan, attempt: { planId: plan.id, key, tries }, history: [{ plan, key }], ...said(value, "said") };
}

/* A gate that runs --------------------------------------------------------------------------- */

/** The host's side. It answers for permission; the gate only asks. */
export interface GateHost {
  /** Works out a plan and changes nothing. Return `{ refused }` to say why there is none. What it throws is not shown. */
  readonly prepare: () => unknown;
  /** Carries out the plan the server kept under that id. If it throws, it is not known whether it happened: to say that it did not, return `{ status: "failed" }`. */
  readonly execute: (request: ExecuteRequest) => unknown;
  /** The reader said no, so the plan can be let go. */
  readonly decline?: (planId: string) => unknown;
}

export interface GateOptions extends GateConfig {
  /** Calls back once, after so many milliseconds, and returns how to call that off. */
  readonly later: (wake: () => void, ms: number) => () => void;
  readonly initial?: GateState;
  /** Called with what to keep, before an approval is sent and whenever that changes. */
  readonly save?: (saved: SavedGate | undefined) => void;
  readonly onProblem?: (problem: string) => void;
}

export interface Gate {
  readonly getState: () => GateState;
  readonly subscribe: (listener: () => void) => () => void;
  readonly prepare: () => void;
  readonly shown: (planId: string) => void;
  readonly inputs: (fingerprint: string) => void;
  readonly approve: (planId: string) => void;
  readonly decline: () => void;
  readonly retry: () => void;
}

/** Timers take 32 bits. A longer wait is taken in parts. */
const LONGEST = 2 ** 31 - 1;

export function createGate(host: GateHost, options: GateOptions): Gate {
  const { later, save, onProblem, now } = options;
  let state = options.initial ?? emptyGate(now());
  let calm: (() => void) | undefined;
  const listeners = new Set<() => void>();
  const ask = (call: () => unknown, then: (reply: unknown) => void) => void Promise.resolve().then(call).then(then, () => then(undefined));

  const send = (event: GateEvent): void => {
    const { state: next, command, problem } = reduceGate(state, event, options);
    if (problem !== undefined) onProblem?.(problem);
    if (next !== state) {
      const kept = saveGate(state);
      state = next;
      calm?.();
      const at = nextWake(state, options);
      calm = at === undefined ? undefined : later(() => send({ type: "tick" }), Math.min(LONGEST, Math.max(0, at - now())));
      const keep = saveGate(state);
      if (!structuralEqual(kept, keep)) {
        try {
          // Before the command runs: a page that closes a moment later still knows its key.
          save?.(keep);
        } catch {
          onProblem?.("save: it could not be kept");
        }
      }
      for (const listener of [...listeners]) listener();
    } else if (event.type === "tick") {
      // Woken early, or from a wait taken in parts.
      const at = nextWake(state, options);
      calm = at === undefined ? undefined : later(() => send({ type: "tick" }), Math.min(LONGEST, Math.max(1, at - now())));
    }
    if (command?.type === "prepare") ask(host.prepare, (reply) => send({ type: "prepared", request: command.request, reply }));
    if (command?.type === "execute") {
      const { type: _, ...request } = command;
      ask(
        () => host.execute(request),
        (reply) => send({ type: "settled", key: request.key, try: request.try, reply }),
      );
    }
    if (command?.type === "decline") ask(() => host.decline?.(command.planId), () => {});
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    prepare: () => send({ type: "prepare" }),
    shown: (planId) => send({ type: "shown", planId }),
    inputs: (fingerprint) => send({ type: "inputs", fingerprint }),
    approve: (planId) => send({ type: "approve", planId }),
    decline: () => send({ type: "decline" }),
    retry: () => state.attempt && send({ type: "retry", key: state.attempt.key }),
  };
}
