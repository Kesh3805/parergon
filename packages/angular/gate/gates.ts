import { computed, inject, Injectable, InjectionToken, isSignal, signal, untracked, type Provider, type Signal } from "@angular/core";
import { canonicalStringify } from "@parergon/core";
import { createGate, emptyGate, restoreGate, type Gate, type GateHost, type GateState, type SavedGate } from "@parergon/core/gate";

export interface GatedActionHost {
  /** What it is, in your words, before there is a plan: "Refund an order". */
  readonly label: string;
  /** Asks your server for a plan and changes nothing. `input` is what the answer pointed at: check it there. Return `{ refused }` to say why there is no plan. */
  readonly prepare: (input: unknown) => unknown;
  /** Sends the plan's id and its key to your server. Return what the server said; a throw means that it is not known. */
  readonly execute: GateHost["execute"];
  /** The reader said no. */
  readonly decline?: GateHost["decline"];
  /** What a plan for this input rests on as things are now, as your page knows them. When it differs from the plan's, the plan falls at once. It may read signals. */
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

/** Where approvals under way are kept, so that a reload does not forget them: `sessionStorage` fits. */
export type GateStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface GatesConfig {
  readonly actions: GatedActions;
  /** It holds the plan of an approval that was sent, so give it only where that may be kept. Without it a reload forgets that one was. */
  readonly storage?: GateStorage;
  /** Something your server sent could not be used. It names a field and never a value. */
  readonly onProblem?: (action: string, problem: string) => void;
}

const CONFIG = new InjectionToken<Signal<GatesConfig>>("PrgGatesConfig");

/**
 * Registers gated actions for everything below: in `bootstrapApplication`, a route or a component's
 * `providers`. Give an object, or a function that may `inject` your services and return an object or a
 * signal of one.
 */
export function provideGates(config: GatesConfig | (() => GatesConfig | Signal<GatesConfig>)): Provider[] {
  return [
    {
      provide: CONFIG,
      useFactory: () => {
        const given = typeof config === "function" ? config() : config;
        return isSignal(given) ? given : signal(given).asReadonly();
      },
    },
    PrgGates,
  ];
}

/** One gate, and the action it is for. */
export interface FoundGate {
  readonly gate: Gate;
  readonly action: GatedActionHost;
  readonly id: string;
}

/**
 * One gate for each action on each input in a message. Two cards for the same thing share it, and one that
 * leaves the page and comes back finds it as it was.
 */
@Injectable()
export class PrgGates {
  private readonly config = inject(CONFIG);
  private readonly actions = computed(() => this.config().actions);
  private readonly gates = new Map<string, Gate>();

  find(name: string, input: unknown, scope: string): FoundGate | undefined {
    const actions = this.actions();
    const action = Object.hasOwn(actions, name) ? actions[name]! : undefined;
    if (!action || input === undefined || input === null) return undefined;
    const id = canonicalStringify([scope, name, input]);
    let gate = this.gates.get(id);
    if (!gate) {
      const latest = () => untracked(this.config);
      const now = () => latest().actions[name] ?? action;
      const at = `parergon.gate:${id}`;
      gate = browserGate(
        { prepare: () => now().prepare(input), execute: (request) => now().execute(request), decline: (planId) => now().decline?.(planId) },
        {
          ...(action.timeoutMs === undefined ? {} : { timeoutMs: action.timeoutMs }),
          initial: kept(latest().storage, at),
          save: (saved) => (saved ? latest().storage?.setItem(at, JSON.stringify(saved)) : latest().storage?.removeItem(at)),
          onProblem: (problem) => latest().onProblem?.(name, problem),
        },
      );
      this.gates.set(id, gate);
    }
    return { gate, action, id };
  }
}

function kept(storage: GateStorage | undefined, at: string): GateState {
  try {
    return restoreGate(JSON.parse(storage?.getItem(at) ?? "null"), Date.now());
  } catch {
    return emptyGate(Date.now());
  }
}
