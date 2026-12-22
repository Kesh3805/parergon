/**
 * Motion for things that change after they have arrived. Each piece here answers one event: a figure
 * got a new value, a row was added, another tab was picked. A render on its own moves nothing.
 *
 * All of it runs on the Web Animations API or a short-lived overlay outside React's tree, so nothing
 * renders twice, the message state never knows, and the DOM afterwards is what a fresh render gives.
 */
import { useContext, useRef, type RefObject } from "react";
import { ArrivalContext, useBeforePaint } from "./arrival.js";

const ROLL_MS = 220;
/** More new rows than this are simply there. */
const MAX_ROWS = 30;

const still = () => typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** True in a message that may move: motion is on, and this is not its first render. */
function useMoves(): () => boolean {
  const arrival = useContext(ArrivalContext);
  return () => arrival?.live === true && !still();
}

/**
 * Rolls the digits that changed from the old value to the new one, and leaves the rest alone. It never
 * passes through a value in between, because every figure shown has to be a real one. Values that
 * change faster than they can be read replace each other at once.
 */
export function useRoll(ref: RefObject<HTMLElement | null>, text: string, value: number): void {
  const moves = useMoves();
  const last = useRef({ text, value, at: -Infinity });
  useBeforePaint(() => {
    const el = ref.current;
    const from = last.current;
    if (!el || from.text === text) return undefined;
    const now = performance.now();
    last.current = { text, value, at: now };
    if (now - from.at < ROLL_MS || !moves()) return undefined;
    return motionKit.roll?.(el, from.text, text, value > from.value);
  }, [text]);
}

/** Rows that join a table already on screen fade in where they belong. Rows already there do not move. */
export function useNewRows(ref: RefObject<HTMLElement | null>, keys: readonly string[]): void {
  const moves = useMoves();
  const known = useRef<ReadonlySet<string>>(undefined);
  const id = keys.join("\n");
  useBeforePaint(() => {
    const before = known.current;
    known.current = new Set(keys);
    const fresh = before ? keys.flatMap((k, i) => (before.has(k) ? [] : [i])) : [];
    if (fresh.length === 0 || fresh.length > MAX_ROWS || !moves()) return;
    motionKit.settle?.(fresh.map((i) => ref.current?.children[i]));
  }, [id]);
}

/** The pill behind tabs or options slides to the one picked, and a tab's panel fades in. At rest both are plain CSS. */
export function usePillSlide(list: RefObject<HTMLElement | null>, selected: number): void {
  const moves = useMoves();
  const last = useRef(selected);
  useBeforePaint(() => {
    const items = list.current?.children;
    const from = items?.[last.current] as HTMLElement | undefined;
    const to = items?.[selected] as HTMLElement | undefined;
    last.current = selected;
    // Where the options scroll, the one picked is in view.
    if (list.current && to && list.current.scrollWidth > list.current.clientWidth) list.current.scrollLeft = to.offsetLeft - list.current.offsetLeft - (list.current.clientWidth - to.offsetWidth) / 2;
    if (!from || !to || from === to || !to.animate || !moves()) return;
    motionKit.slide?.(from, to);
  }, [selected]);
}

let sliding = false;
/** True while a slider is held. */
export const isSliding = (): boolean => sliding;
const hold = (held: boolean): void => {
  sliding = held;
};

/** What the motion that loads on demand (glide.ts) shares with this one: handed over, so a bundler does not split the first load. */
export const motionKit = {
  ROLL_MS,
  hold,
  useBeforePaint,
  useMoves,
  /** These come with glide.ts; until then a figure, a tab or a row changes at once. */
  roll: undefined as ((el: HTMLElement, was: string, text: string, up: boolean) => () => void) | undefined,
  slide: undefined as ((from: HTMLElement, to: HTMLElement) => void) | undefined,
  settle: undefined as ((rows: readonly (Element | undefined)[]) => void) | undefined,
};
