"use client";
/**
 * The experience layer (ADR-042). Parergon owns what a transition means; the host owns how it feels.
 *
 * Components name what happened (`artifact.hydrate`, `tool.recover`) and never how it moves. A recipe
 * maps an event to a primitive, a duration and an easing, for a profile: quiet (the default),
 * balanced or expressive. Hosts may adjust recipes, as data only, and every recipe is checked:
 * an allowlisted primitive, a bounded duration and stagger, no CSS of its own. A model can choose
 * none of it.
 *
 * Three rules hold whatever the profile:
 * 1. Animation never delays, changes or decides state: it is drawn downstream of what is true.
 * 2. Every animated experience has an immediate one. `reducedMotion: "system"` follows the reader's
 *    setting, "reduce" makes changes instant, "none" turns motion off. No profile overrides the reader.
 * 3. A transition keeps identity, meaning and the figures as they are: nothing counts up or grows
 *    in a way that could be read as a measurement.
 *
 * `<ParergonExperience>` may be nested; the nearest one wins for what it sets, and the reader's
 * setting always wins over all of them. Its styles are in `@parergon/react/experience.css`.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { createMotionCoordinator, EASINGS, type MotionCoordinator } from "./coordinator.js";

export { createMotionCoordinator, keyframesFor, MAX_MOVING, planMotion, systemClock, type CoordinatorOptions, type InstantReason, type MotionClock, type MotionCoordinator, type MotionPlan, type MotionRequest, type Planned, type PlanInput } from "./coordinator.js";

export type MotionEvent =
  | "message.stream"
  | "tool.start"
  | "tool.complete"
  | "tool.recover"
  | "citation.expand"
  | "artifact.hydrate"
  | "artifact.expand"
  | "chart.reveal"
  | "chart.update"
  | "chart.morph"
  | "chart.highlight"
  | "chart.view";

export const MOTION_EVENTS: readonly MotionEvent[] = ["message.stream", "tool.start", "tool.complete", "tool.recover", "citation.expand", "artifact.hydrate", "artifact.expand", "chart.reveal", "chart.update", "chart.morph", "chart.highlight", "chart.view"];

/** What a transition may do. Each is drawn with transform, opacity, clip-path or a stroke only. */
export type MotionPrimitive = "none" | "fade" | "rise" | "scale" | "clip" | "stroke" | "crossfade" | "morph";
const PRIMITIVES: readonly MotionPrimitive[] = ["none", "fade", "rise", "scale", "clip", "stroke", "crossfade", "morph"];

export type Easing = keyof typeof EASINGS;

export interface Recipe {
  readonly primitive: MotionPrimitive;
  readonly durationMs: number;
  readonly easing?: Easing;
  /** Between parts that arrive together, such as several steps. */
  readonly staggerMs?: number;
}

export type Profile = "quiet" | "balanced" | "expressive";
export type Density = "compact" | "comfortable" | "spacious";

export interface ExperienceConfig {
  readonly profile?: Profile;
  readonly density?: Density;
  readonly motion?: {
    readonly enabled?: boolean;
    /** Multiplies every duration, from 0.5 to 2. */
    readonly durationScale?: number;
    readonly reducedMotion?: "system" | "reduce" | "none";
  };
  /** Adjustments to the profile's recipes, checked before use. */
  readonly recipes?: Partial<Record<MotionEvent, Recipe>>;
}

/** What a transition is in each profile. Quiet is designed, not bare: it is short and still. */
export const PROFILES: Readonly<Record<Profile, Readonly<Record<MotionEvent, Recipe>>>> = {
  quiet: {
    "message.stream": { primitive: "fade", durationMs: 160 },
    "tool.start": { primitive: "fade", durationMs: 140 },
    "tool.complete": { primitive: "scale", durationMs: 180 },
    "tool.recover": { primitive: "scale", durationMs: 200 },
    "citation.expand": { primitive: "clip", durationMs: 180 },
    "artifact.hydrate": { primitive: "crossfade", durationMs: 180 },
    "artifact.expand": { primitive: "fade", durationMs: 180 },
    "chart.reveal": { primitive: "fade", durationMs: 200 },
    "chart.update": { primitive: "none", durationMs: 0 },
    "chart.morph": { primitive: "crossfade", durationMs: 180 },
    "chart.highlight": { primitive: "fade", durationMs: 120 },
    "chart.view": { primitive: "none", durationMs: 0 },
  },
  balanced: {
    "message.stream": { primitive: "fade", durationMs: 200 },
    "tool.start": { primitive: "rise", durationMs: 220, staggerMs: 40 },
    "tool.complete": { primitive: "scale", durationMs: 260 },
    "tool.recover": { primitive: "scale", durationMs: 300 },
    "citation.expand": { primitive: "clip", durationMs: 240 },
    "artifact.hydrate": { primitive: "rise", durationMs: 320 },
    "artifact.expand": { primitive: "scale", durationMs: 260 },
    "chart.reveal": { primitive: "stroke", durationMs: 520 },
    "chart.update": { primitive: "morph", durationMs: 220 },
    "chart.morph": { primitive: "morph", durationMs: 420 },
    "chart.highlight": { primitive: "fade", durationMs: 160 },
    "chart.view": { primitive: "crossfade", durationMs: 200 },
  },
  expressive: {
    "message.stream": { primitive: "rise", durationMs: 240 },
    "tool.start": { primitive: "rise", durationMs: 280, staggerMs: 60 },
    "tool.complete": { primitive: "scale", durationMs: 340, easing: "enter" },
    "tool.recover": { primitive: "scale", durationMs: 380, easing: "enter" },
    "citation.expand": { primitive: "clip", durationMs: 300 },
    "artifact.hydrate": { primitive: "clip", durationMs: 460, staggerMs: 60 },
    "artifact.expand": { primitive: "scale", durationMs: 340 },
    "chart.reveal": { primitive: "stroke", durationMs: 780, easing: "enter" },
    "chart.update": { primitive: "morph", durationMs: 280 },
    "chart.morph": { primitive: "morph", durationMs: 560, easing: "enter" },
    "chart.highlight": { primitive: "fade", durationMs: 200 },
    "chart.view": { primitive: "crossfade", durationMs: 260, easing: "enter" },
  },
};

const MAX_DURATION = 900;
const MAX_STAGGER = 120;

/** A recipe from a host, or why it was not taken. A refused recipe falls back to the profile's. */
export function checkRecipe(event: string, recipe: unknown): { ok: true; recipe: Recipe } | { ok: false; reason: string } {
  if (!MOTION_EVENTS.includes(event as MotionEvent)) return { ok: false, reason: `"${event}" is not a motion event` };
  if (typeof recipe !== "object" || recipe === null || Array.isArray(recipe)) return { ok: false, reason: `The recipe for ${event} is not an object` };
  const r = recipe as Record<string, unknown>;
  for (const key of Object.keys(r)) if (!["primitive", "durationMs", "easing", "staggerMs"].includes(key)) return { ok: false, reason: `The recipe for ${event} has "${key}", which recipes cannot set` };
  if (!PRIMITIVES.includes(r.primitive as MotionPrimitive)) return { ok: false, reason: `The recipe for ${event} names no known primitive` };
  if (typeof r.durationMs !== "number" || !Number.isFinite(r.durationMs) || r.durationMs < 0 || r.durationMs > MAX_DURATION) return { ok: false, reason: `The recipe for ${event} lasts outside 0 to ${MAX_DURATION} ms` };
  if (r.easing !== undefined && !(r.easing as string in EASINGS)) return { ok: false, reason: `The recipe for ${event} names no known easing` };
  if (r.staggerMs !== undefined && (typeof r.staggerMs !== "number" || !Number.isFinite(r.staggerMs) || r.staggerMs < 0 || r.staggerMs > MAX_STAGGER)) return { ok: false, reason: `The recipe for ${event} staggers outside 0 to ${MAX_STAGGER} ms` };
  return { ok: true, recipe: { primitive: r.primitive as MotionPrimitive, durationMs: r.durationMs, ...(r.easing ? { easing: r.easing as Easing } : {}), ...(r.staggerMs !== undefined ? { staggerMs: r.staggerMs as number } : {}) } };
}

export interface Experience {
  readonly profile: Profile;
  readonly density: Density;
  readonly reducedMotion: "system" | "reduce" | "none";
  readonly durationScale: number;
  readonly enabled: boolean;
  readonly recipes: Readonly<Record<MotionEvent, Recipe>>;
  /** Recipes a host gave that were not taken, and why. */
  readonly refused: readonly string[];
}

export const DEFAULT_EXPERIENCE: Experience = { profile: "quiet", density: "comfortable", reducedMotion: "system", durationScale: 1, enabled: true, recipes: PROFILES.quiet, refused: [] };

/** The nearest settings over the ones around them. Pure, for tests and servers. */
export function resolveExperience(outer: Experience, own: ExperienceConfig): Experience {
  const profile = own.profile ?? outer.profile;
  const refused: string[] = [];
  // A new profile starts from its own recipes; the outer host's adjustments do not cross a profile change.
  const base: Record<MotionEvent, Recipe> = { ...(own.profile && own.profile !== outer.profile ? PROFILES[profile] : outer.recipes) };
  for (const [event, recipe] of Object.entries(own.recipes ?? {})) {
    const checked = checkRecipe(event, recipe);
    if (checked.ok) base[event as MotionEvent] = checked.recipe;
    else refused.push(checked.reason);
  }
  const scale = own.motion?.durationScale;
  return {
    profile,
    density: own.density ?? outer.density,
    // Turning motion down is always allowed; a nested boundary cannot turn back on what an outer one turned off.
    reducedMotion: strictest(outer.reducedMotion, own.motion?.reducedMotion ?? outer.reducedMotion),
    durationScale: scale === undefined || !Number.isFinite(scale) ? outer.durationScale : Math.min(2, Math.max(0.5, scale)),
    enabled: outer.enabled && own.motion?.enabled !== false,
    recipes: base,
    refused: [...outer.refused, ...refused],
  };
}

const STRICT = { system: 0, reduce: 1, none: 2 } as const;
function strictest(a: Experience["reducedMotion"], b: Experience["reducedMotion"]): Experience["reducedMotion"] {
  return STRICT[a] >= STRICT[b] ? a : b;
}

const ExperienceContext = createContext<Experience>(DEFAULT_EXPERIENCE);
const CoordinatorContext = createContext<MotionCoordinator | undefined>(undefined);

/** The nearest boundary's coordinator, or none outside a ParergonExperience. */
export function useMotionCoordinator(): MotionCoordinator | undefined {
  return useContext(CoordinatorContext);
}

const query = "(prefers-reduced-motion: reduce)";
const subscribe = (fn: () => void) => {
  if (typeof matchMedia === "undefined") return () => {};
  const m = matchMedia(query);
  m.addEventListener("change", fn);
  return () => m.removeEventListener("change", fn);
};
const prefersReduced = () => typeof matchMedia !== "undefined" && matchMedia(query).matches;

/** Whether things should move here, now: the reader, then the host. */
export function useMotion(event: MotionEvent): { readonly animate: boolean; readonly recipe: Recipe; readonly durationMs: number; readonly easing: string } {
  const x = useContext(ExperienceContext);
  const reader = useSyncExternalStore(subscribe, prefersReduced, () => false);
  const recipe = x.recipes[event];
  const animate = x.enabled && recipe.primitive !== "none" && x.reducedMotion !== "none" && x.reducedMotion !== "reduce" && !reader;
  return { animate, recipe, durationMs: animate ? Math.round(recipe.durationMs * x.durationScale) : 0, easing: EASINGS[recipe.easing ?? "standard"] };
}

export function useExperience(): Experience {
  return useContext(ExperienceContext);
}

/** CSS variables and attributes the stylesheet reads: one per event, never CSS from the host. */
function styleOf(x: Experience): CSSProperties {
  const style: Record<string, string> = {};
  for (const event of MOTION_EVENTS) {
    const r = x.recipes[event];
    const name = event.replace(".", "-");
    style[`--prg-m-${name}-ms`] = `${Math.round(r.durationMs * x.durationScale)}ms`;
    style[`--prg-m-${name}-ease`] = EASINGS[r.easing ?? "standard"];
    style[`--prg-m-${name}-stagger`] = `${r.staggerMs ?? 0}ms`;
  }
  return style as CSSProperties;
}

export interface ParergonExperienceProps extends ExperienceConfig {
  readonly children?: ReactNode;
  readonly className?: string;
}

/** Sets how everything inside it looks and moves. Nest one for a part of the app that should differ. */
export function ParergonExperience({ children, className, ...config }: ParergonExperienceProps): ReactNode {
  const outer = useContext(ExperienceContext);
  const key = JSON.stringify(config);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const x = useMemo(() => resolveExperience(outer, config), [outer, key]);
  // One coordinator per boundary; it reads the policy as it is when a batch is planned.
  const live = useRef(x);
  live.current = x;
  const coordinator = useMemo(() => createMotionCoordinator({ experience: () => live.current, readerReduces: prefersReduced }), []);
  useEffect(() => () => coordinator.dispose(), [coordinator]);
  const attrs: Record<string, string> = {};
  for (const event of MOTION_EVENTS) attrs[`data-prg-m-${event.replace(".", "-")}`] = x.recipes[event].primitive;
  return (
    <ExperienceContext.Provider value={x}>
      <CoordinatorContext.Provider value={coordinator}>
      <div
        className={className ? `prg-experience ${className}` : "prg-experience"}
        data-prg-profile={x.profile}
        data-prg-density={x.density}
        data-prg-reduce={!x.enabled || x.reducedMotion !== "system" ? "true" : undefined}
        style={styleOf(x)}
        {...attrs}
      >
        {children}
      </div>
      </CoordinatorContext.Provider>
    </ExperienceContext.Provider>
  );
}
