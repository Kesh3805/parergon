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
import { createMotionCoordinator, DEFAULT_EXPERIENCE, experienceAttributes, experienceStyle, motionFor, resolveExperience, type Experience, type ExperienceConfig, type MotionCoordinator, type MotionEvent, type MotionNow } from "@parergon/core/experience";
import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

export {
  checkRecipe, createMotionCoordinator, DEFAULT_EXPERIENCE, keyframesFor, MAX_MOVING, MOTION_EVENTS, planMotion, PROFILES, resolveExperience, systemClock,
  type CoordinatorOptions, type Density, type Easing, type Experience, type ExperienceConfig, type InstantReason, type MotionClock, type MotionCoordinator, type MotionEvent, type MotionPlan, type MotionPrimitive, type MotionRequest, type Planned, type PlanInput, type Profile, type Recipe,
} from "@parergon/core/experience";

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
export function useMotion(event: MotionEvent): MotionNow {
  return motionFor(useContext(ExperienceContext), event, useSyncExternalStore(subscribe, prefersReduced, () => false));
}

export function useExperience(): Experience {
  return useContext(ExperienceContext);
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
  return (
    <ExperienceContext.Provider value={x}>
      <CoordinatorContext.Provider value={coordinator}>
      <div
        className={className ? `prg-experience ${className}` : "prg-experience"}
        style={experienceStyle(x) as CSSProperties}
        {...experienceAttributes(x)}
      >
        {children}
      </div>
      </CoordinatorContext.Provider>
    </ExperienceContext.Provider>
  );
}
