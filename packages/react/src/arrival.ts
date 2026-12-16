/**
 * Arrival motion. What lands while an answer streams settles in; everything else is simply there:
 * a conversation reopened, the server's HTML, the first render. The class of motion is decided here
 * and drawn by styles.css, which also honours prefers-reduced-motion.
 *
 * Effects mark the DOM, so nothing renders twice for it. React runs children's effects before their
 * parents', which is what lets a card arrive as one piece: while its children ask, it has not settled.
 */
import { createContext, useContext, useEffect, useInsertionEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";

export const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
/** Longer than the last delay plus the longest animation in styles.css. */
const SETTLED_MS = 1600;
/** Blocks cascade in order, but the last never waits for a long queue. */
const MAX_STEPS = 6;
/** Containers with no look of their own: their children arrive, not they. */
const LAYOUT = new Set(["Stack", "Row", "Grid"]);

interface Arrival {
  /** Off until the first commit, so what was already there does not animate. */
  live: boolean;
  streaming: boolean;
  marked: HTMLElement[];
}
interface Unit {
  settled: boolean;
}
export const ArrivalContext = createContext<Arrival | undefined>(undefined);
/** The nearest node that arrives as one piece. */
export const UnitContext = createContext<Unit | undefined>(undefined);

/** One per message component. Outlives the empty shell shown before the first event. */
export function useArrivals(enabled: boolean): Arrival | undefined {
  const arrival = useMemo<Arrival>(() => ({ live: false, streaming: false, marked: [] }), []);
  useEffect(() => {
    arrival.live = true;
    return () => {
      arrival.live = false;
    };
  }, [arrival]);
  return enabled ? arrival : undefined;
}

/** Called by the message body: runs around the nodes' own effects. */
export function useArrivalPass(arrival: Arrival | undefined, streaming: boolean): void {
  useInsertionEffect(() => {
    if (arrival) arrival.streaming = streaming;
  }, [arrival, streaming]);
  useBeforePaint(() => {
    if (!arrival?.marked.length) return;
    const marked = arrival.marked.splice(0);
    // The mark goes once it has played, or showing a hidden panel again would replay it.
    setTimeout(() => 
      marked.forEach((el) => {
        el.removeAttribute("data-prg-arrive");
        el.style.removeProperty("--prg-step");
        if (!el.getAttribute("style")) el.removeAttribute("style");
      }), SETTLED_MS);
  });
}

/** Marks a node that has just arrived. Returns the unit its children belong to. */
export function useArrival(ref: RefObject<HTMLElement | null>, type: string | undefined, pending: boolean): Unit | undefined {
  const arrival = useContext(ArrivalContext);
  const parent = useContext(UnitContext);
  const own = useRef<Unit>({ settled: false }).current;
  const layout = type !== undefined && LAYOUT.has(type);
  // Runs when the node mounts, and again when its placeholder gives way to the real thing.
  useBeforePaint(() => {
    const el = ref.current;
    if (el && type !== undefined && !layout && arrival?.live && arrival.streaming && (!parent || parent.settled)) {
      el.style.setProperty("--prg-step", String(Math.min(arrival.marked.length, MAX_STEPS)));
      el.setAttribute("data-prg-arrive", "");
      arrival.marked.push(el);
    }
    own.settled = true;
    return () => {
      own.settled = false;
    };
  }, [ref, arrival, parent, own, layout, type, pending]);
  return layout ? parent : own;
}
