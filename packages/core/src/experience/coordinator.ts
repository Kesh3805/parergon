/**
 * The motion coordinator (ADR-042): which transitions play when several things happen at once.
 *
 * Two halves, as reviewed. `planMotion` is pure: requests, the policy and what is already moving go
 * in; a small declarative schedule comes out, with no clocks and no timestamps, only an order and a
 * stagger slot. `createMotionCoordinator` executes it: it owns start, interruption and clean-up, with
 * an injected clock so tests are deterministic.
 *
 * The rules, in the order they apply:
 * 1. A later request for the same target replaces an earlier one in the same batch (superseded).
 * 2. A request for a target that is still moving finishes that motion at once, then plays.
 * 3. Motion turned off or reduced (by the host or the reader) means instant, whatever the recipe.
 * 4. A run drawn from history, or a target out of view, is instant: nobody is watching it arrive.
 * 5. A recipe of `none` is instant.
 * 6. At most MAX_MOVING things move at once; the rest are simply there.
 * Animation never decides state: everything planned "instant" is already correct on the page.
 */
import type { Experience, MotionEvent, MotionPrimitive, Recipe } from "./index.js";

/** What is asked of an element that moves. Core knows no page, so this is as much of one as it needs. */
export interface MovingElement {
  readonly isConnected: boolean;
  getBoundingClientRect(): { readonly top: number; readonly bottom: number; readonly left: number; readonly right: number };
  animate?(frames: Frames, options: { duration: number; delay: number; easing: string; fill: "backwards" }): { finish(): void };
}
export type Frames = Record<string, string | number>[];
const page = globalThis as unknown as { readonly innerHeight?: number; readonly innerWidth?: number; readonly getComputedStyle?: (el: unknown) => { readonly direction: string }; setTimeout(fn: () => void, ms: number): number; clearTimeout(id: number): void; queueMicrotask(fn: () => void): void };

export const EASINGS = {
  standard: "cubic-bezier(0.16, 1, 0.3, 1)",
  enter: "cubic-bezier(0.23, 1, 0.32, 1)",
  exit: "cubic-bezier(0.4, 0, 1, 1)",
  linear: "linear",
} as const;

/** Enough to read as a sequence; more than this at once reads as noise. */
export const MAX_MOVING = 6;

export interface MotionRequest {
  readonly id: string;
  readonly event: MotionEvent;
  /** Stable identity of what moves: the same step, mark or artifact across renders. */
  readonly target: string;
  /** Drawn from a snapshot: it has already happened. */
  readonly history?: boolean;
  /** Out of view when requested. */
  readonly hidden?: boolean;
}

export type InstantReason = "policy" | "history" | "hidden" | "none" | "crowded";

export type Planned =
  | { readonly id: string; readonly event: MotionEvent; readonly target: string; readonly play: "animate"; readonly recipe: Recipe; readonly slot: number }
  | { readonly id: string; readonly event: MotionEvent; readonly target: string; readonly play: "instant"; readonly reason: InstantReason };

export interface MotionPlan {
  readonly steps: readonly Planned[];
  /** Requests replaced by a later one for the same target. */
  readonly superseded: readonly string[];
  /** Targets whose running motion must finish now. */
  readonly interrupt: readonly string[];
}

export interface PlanInput {
  readonly requests: readonly MotionRequest[];
  readonly experience: Experience;
  readonly readerReduces: boolean;
  /** Targets moving now. */
  readonly running: ReadonlySet<string>;
}

export function planMotion({ requests, experience: x, readerReduces, running }: PlanInput): MotionPlan {
  const latest = new Map<string, MotionRequest>();
  for (const r of requests) latest.set(r.target, r);
  const kept = requests.filter((r) => latest.get(r.target) === r);
  const superseded = requests.filter((r) => latest.get(r.target) !== r).map((r) => r.id);
  const interrupt = kept.filter((r) => running.has(r.target)).map((r) => r.target);
  const off = !x.enabled || x.reducedMotion !== "system" || readerReduces;
  let moving = running.size - interrupt.length;
  const slots = new Map<MotionEvent, number>();
  const steps = kept.map((r): Planned => {
    const base = { id: r.id, event: r.event, target: r.target };
    const recipe = x.recipes[r.event];
    const reason: InstantReason | undefined = off ? "policy" : r.history ? "history" : r.hidden ? "hidden" : recipe.primitive === "none" ? "none" : moving >= MAX_MOVING ? "crowded" : undefined;
    if (reason) return { ...base, play: "instant", reason };
    moving += 1;
    const slot = slots.get(r.event) ?? 0;
    slots.set(r.event, slot + 1);
    return { ...base, play: "animate", recipe, slot };
  });
  return { steps, superseded, interrupt };
}

/** Keyframes per primitive: transform, opacity, filter and clip-path only, never a size. */
export function keyframesFor(primitive: MotionPrimitive, rtl = false): Frames {
  switch (primitive) {
    case "fade":
      return [{ opacity: 0 }, { opacity: 1 }];
    case "rise":
      return [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }];
    case "scale":
      return [{ opacity: 0, transform: "scale(0.6)" }, { opacity: 1, transform: "none" }];
    case "crossfade":
      return [{ opacity: 0, filter: "blur(2px)" }, { opacity: 1, filter: "blur(0)" }];
    case "clip":
      return [{ opacity: 0, clipPath: "inset(0 0 12% 0 round 22px)" }, { opacity: 1, clipPath: "inset(0 0 0 0 round 22px)" }];
    case "stroke":
      // Revealed from the start of the reading direction: it appears, it does not grow.
      return [{ clipPath: rtl ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)" }, { clipPath: "inset(0)" }];
    default:
      return [];
  }
}

export interface MotionClock {
  /** Runs fn after ms; returns a cancel. */
  after(ms: number, fn: () => void): () => void;
  /** Runs fn after the current commit and before the next paint. */
  defer(fn: () => void): void;
}

export const systemClock: MotionClock = {
  after(ms, fn) {
    const h = page.setTimeout(fn, ms);
    return () => page.clearTimeout(h);
  },
  defer: (fn) => page.queueMicrotask(fn),
};

export interface MotionCoordinator {
  /** Asks for a motion on an element. Requests in the same commit are planned together. */
  request(r: Omit<MotionRequest, "hidden">, el: MovingElement): void;
  /** Finishes everything at once and forgets it. */
  dispose(): void;
}

export interface CoordinatorOptions {
  readonly experience: () => Experience;
  readonly readerReduces: () => boolean;
  readonly clock?: MotionClock;
  /** Whether a viewer could see it. Default: connected and within the viewport. */
  readonly visible?: (el: MovingElement) => boolean;
  /** Each plan, as executed: for tests and devtools. */
  readonly onPlan?: (plan: MotionPlan) => void;
}

function inView(el: MovingElement): boolean {
  if (!el.isConnected) return false;
  if (page.innerHeight === undefined || page.innerWidth === undefined) return true;
  const r = el.getBoundingClientRect();
  return r.bottom >= 0 && r.top <= page.innerHeight && r.right >= 0 && r.left <= page.innerWidth;
}

export function createMotionCoordinator({ experience, readerReduces, clock = systemClock, visible = inView, onPlan }: CoordinatorOptions): MotionCoordinator {
  let queue: { r: MotionRequest; el: MovingElement }[] = [];
  const running = new Map<string, { anim: { finish(): void }; cancel: () => void }>();
  const stop = (target: string) => {
    const r = running.get(target);
    if (!r) return;
    running.delete(target);
    r.cancel();
    r.anim.finish();
  };
  const flush = () => {
    const batch = queue;
    queue = [];
    if (!batch.length) return;
    const x = experience();
    const byId = new Map(batch.map((b) => [b.r.id, b.el]));
    const plan = planMotion({ requests: batch.map((b) => ({ ...b.r, hidden: !visible(b.el) })), experience: x, readerReduces: readerReduces(), running: new Set(running.keys()) });
    for (const target of plan.interrupt) stop(target);
    for (const step of plan.steps) {
      if (step.play !== "animate") continue;
      const el = byId.get(step.id)!;
      if (typeof el.animate !== "function") continue;
      const rtl = page.getComputedStyle?.(el).direction === "rtl";
      const duration = Math.round(step.recipe.durationMs * x.durationScale);
      const delay = step.slot * (step.recipe.staggerMs ?? 0);
      // "backwards" holds the first frame through the delay, so nothing flashes at its end state first.
      const anim = el.animate(keyframesFor(step.recipe.primitive, rtl), { duration, delay, easing: EASINGS[step.recipe.easing ?? "standard"], fill: "backwards" });
      const cancel = clock.after(delay + duration, () => {
        if (running.get(step.target)?.anim === anim) running.delete(step.target);
      });
      running.set(step.target, { anim, cancel });
    }
    onPlan?.(plan);
  };
  return {
    request(r, el) {
      if (!queue.length) clock.defer(flush);
      queue.push({ r, el });
    },
    dispose() {
      queue = [];
      for (const target of [...running.keys()]) stop(target);
    },
  };
}
