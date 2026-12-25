/**
 * Host actions, with React's rules and React's words: an action runs only if the app registered it,
 * a question is asked first when the app set one, the payload is checked as it is sent, and one press
 * is one run. What was confirmed is what is sent, never what data or a patch has since put in its place.
 */
import { computed, InjectionToken, signal, untracked, type Signal } from "@angular/core";
import { checkSchema, diag, isActionRef, structuralEqual, type Diagnostic, type FrameNode, type StandardSchemaV1 } from "@parergon/core";

type Payload = { readonly [key: string]: unknown } | undefined;

export interface HostAction {
  /**
   * Runs the action. The app must still authorize it on its server. Throw an Error to show its message;
   * return `{ message }` to show that instead of "Done". `actionId` is unique per attempt.
   */
  readonly handler: (payload: Payload, context: { readonly actionId: string; readonly messageId: string }) => unknown;
  /** Checks the payload as it is sent (sync). Any Standard Schema: Zod, Valibot, ArkType. */
  readonly schema?: StandardSchemaV1;
  /**
   * If set, the reader must confirm first. Exactly what was confirmed is sent: if the payload changes
   * while the question is open, it closes. Throw an Error to refuse with a message instead.
   */
  readonly confirm?: string | ((payload: Payload) => string);
}

export type HostActions = { readonly [name: string]: HostAction };

export interface ActionState {
  readonly status: "idle" | "confirming" | "pending" | "success" | "error";
  readonly result?: unknown;
  readonly error?: string;
}

/** What a button or form needs of the message it is in. The message provides it. */
export interface PrgActionHost {
  readonly hostActions: Signal<HostActions>;
  report(diagnostic: Diagnostic): void;
}

export const PRG_ACTION_HOST = new InjectionToken<PrgActionHost>("PrgActionHost");

/** One press of a control: what it will do, fixed at that moment. */
interface Attempt {
  readonly action: string;
  readonly payload: Payload;
  readonly owner: string;
  readonly confirmText?: string;
  readonly sends?: string;
}
type Kept = ActionState & { readonly attempt: Attempt };

export interface ActionHandle {
  readonly state: Signal<ActionState>;
  readonly confirmText: Signal<string>;
  /** What will be sent, written out, when the words of the question were fixed before it was known. */
  readonly sends: Signal<string>;
  /** The same, as it is. */
  readonly asked: Signal<Payload>;
  /** The app offers it. */
  readonly available: Signal<boolean>;
  /** Pressing would do nothing: it is running, asking, or not available. */
  readonly blocked: Signal<boolean>;
  run(): void;
  confirm(): void;
  cancel(): void;
}

const IDLE: ActionState = { status: "idle" };
const UNAVAILABLE: ActionState = { status: "error", error: "This action is not available." };
const written = (payload: Payload) =>
  Object.entries(payload ?? {}).flatMap(([k, v]) => (v === undefined ? [] : [`${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`])).join(", ");
const errorText = (e: unknown, otherwise: string) => (e instanceof Error && e.message ? e.message : otherwise);

/** Distinguishes attempts across remounts, reloads and tabs, so a host can use actionId for idempotency. */
let attempts = 0;
const newAttemptId = (): string => `${[...crypto.getRandomValues(new Uint32Array(2))].map((n) => n.toString(36)).join("")}-${++attempts}`;

/** The actions of one node. It lives with the node, so one that is running is not lost while the node waits for data. */
export class NodeActions {
  private readonly kept = signal<{ readonly [prop: string]: Kept }>({});
  private readonly inFlight = new Set<string>();
  private readonly handles = new Map<string, ActionHandle>();

  constructor(
    private readonly node: Signal<FrameNode | undefined>,
    private readonly messageId: Signal<string>,
    private readonly host: PrgActionHost | null,
  ) {}

  /** A question or outcome about an earlier payload no longer applies once the payload changes. */
  forgetStale(): void {
    const all = this.kept();
    const current = Object.entries(all).filter(([prop, s]) => this.isCurrent(prop, s));
    if (current.length < Object.keys(all).length) this.kept.set(Object.fromEntries(current));
  }

  for(prop: string): ActionHandle {
    let handle = this.handles.get(prop);
    if (!handle) this.handles.set(prop, (handle = this.make(prop)));
    return handle;
  }

  private isCurrent(prop: string, s: Kept): boolean {
    const node = this.node();
    const ref = node?.props[prop];
    if (node?.stateKey !== s.attempt.owner) return false;
    return s.status === "pending" || (isActionRef(ref) && ref.action === s.attempt.action && structuralEqual(ref.payload, s.attempt.payload));
  }

  private registered(name: string): HostAction | undefined {
    const actions = this.host?.hostActions() ?? {};
    return Object.hasOwn(actions, name) ? actions[name] : undefined;
  }

  private make(prop: string): ActionHandle {
    const ref = computed(() => {
      const r = this.node()?.props[prop];
      return isActionRef(r) && this.registered(r.action) ? r : undefined;
    });
    const stored = computed(() => {
      const s = this.kept()[prop];
      return s && this.isCurrent(prop, s) ? s : undefined;
    });
    const state = computed<ActionState>(() => (ref() ? (stored() ?? IDLE) : UNAVAILABLE));
    const set = (attempt: Attempt, next: ActionState) => this.kept.update((all) => ({ ...all, [prop]: { ...next, attempt } }));

    const refuse = (attempt: Attempt) => {
      this.host!.report(diag("action.rejected", "error", `Action "${attempt.action}" payload rejected`, { messageId: this.messageId(), nodeId: this.node()!.id }));
      set(attempt, { status: "error", error: "This action could not be sent." });
    };
    const dispatch = (attempt: Attempt) => {
      const host = this.registered(attempt.action);
      const node = this.node();
      const running = `${attempt.owner}\u0000${prop}`;
      if (!host || !node || this.inFlight.has(running)) return;
      const messageId = this.messageId();
      const context = { messageId, nodeId: node.id };
      if (host.schema && !checkSchema(host.schema, attempt.payload).ok) return refuse(attempt);
      this.inFlight.add(running);
      const actionId = `${node.stateKey}#${newAttemptId()}`;
      set(attempt, { status: "pending" });
      // An answer about a node that has since been replaced says nothing about the one in its place.
      const settle = (next: ActionState) => {
        if (this.kept()[prop]?.attempt === attempt) set(attempt, next);
      };
      Promise.resolve()
        .then(() => host.handler(attempt.payload, { actionId, messageId }))
        .then(
          (result) => settle({ status: "success", result }),
          (error: unknown) => {
            this.host!.report(diag("action.failed", "error", `Action "${attempt.action}" failed`, context));
            settle({ status: "error", error: errorText(error, "Action failed") });
          },
        )
        .finally(() => this.inFlight.delete(running));
    };

    const run = () => {
      const r = ref();
      const { status } = state();
      if (!r || status === "pending" || status === "confirming") return;
      const attempt: Attempt = { action: r.action, payload: r.payload, owner: this.node()!.stateKey };
      // Data it points at that is not there would reach the app as nothing at all. What a reader left empty may.
      if (this.node()!.bindings.some((b) => b.propPointer.startsWith(`/${prop}/`) && !b.dataPointer.startsWith("state:") && b.state !== "present" && b.state !== "null")) return refuse(attempt);
      const ask = this.registered(r.action)!.confirm;
      if (ask === undefined) {
        dispatch(attempt);
        return;
      }
      try {
        // Words fixed in advance cannot vouch for what the answer put in the payload, so it is shown with them.
        set({ ...attempt, ...(typeof ask === "string" ? { confirmText: ask, sends: written(attempt.payload) } : { confirmText: ask(attempt.payload) }) }, { status: "confirming" });
      } catch (error) {
        set(attempt, { status: "error", error: errorText(error, "This action is not possible.") });
      }
    };

    return {
      state,
      confirmText: computed(() => stored()?.attempt.confirmText ?? ""),
      sends: computed(() => stored()?.attempt.sends ?? ""),
      asked: computed(() => (stored()?.attempt.sends ? stored()!.attempt.payload : undefined)),
      available: computed(() => ref() !== undefined),
      blocked: computed(() => state() === UNAVAILABLE || state().status === "pending" || state().status === "confirming"),
      run: () => untracked(run),
      confirm: () =>
        untracked(() => {
          const s = stored();
          if (s?.status === "confirming") dispatch(s.attempt);
        }),
      cancel: () =>
        untracked(() => {
          const s = stored();
          if (s?.status === "confirming") set(s.attempt, IDLE);
        }),
    };
  }
}

/** What the app says happened, when its result carries a message. */
export function outcome({ status, error, result }: ActionState): string {
  const message = typeof result === "object" && result !== null ? (result as { message?: unknown }).message : undefined;
  if (status === "pending") return "Working…";
  if (status === "success") return typeof message === "string" && message ? message : "Done";
  return status === "error" ? (error ?? "Failed") : "";
}
