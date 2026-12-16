/**
 * Motion for things that change after they have arrived. Each piece here answers one event: a figure
 * got a new value, a row was added, another tab was picked. A render on its own moves nothing.
 *
 * All of it runs on the Web Animations API or a short-lived overlay outside React's tree, so nothing
 * renders twice, the message state never knows, and the DOM afterwards is what a fresh render gives.
 */
import { useContext, useEffect, useRef, type RefObject } from "react";
import { ArrivalContext, useBeforePaint } from "./arrival.js";

export const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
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
    const overlay = document.createElement("span");
    overlay.className = "prg-roll";
    overlay.setAttribute("aria-hidden", "true");
    overlay.style.setProperty("--prg-from", value > from.value ? "1" : "-1");
    // Digit by digit only between figures of one length: with a digit more or less, "10,990" would pass
    // through "0,990". Those change whole. The characters are drawn by CSS from attributes: they are
    // not text a reader could select, search or hear twice.
    const alike = from.text.length === text.length;
    (alike ? [...text] : [text]).forEach((char, i) => {
      const column = document.createElement("i");
      const old = alike ? from.text[i] : "";
      column.dataset["to"] = char;
      if (old !== char) column.dataset["was"] = old ?? "";
      overlay.append(column);
    });
    el.append(overlay);
    el.dataset["roll"] = "";
    const done = () => {
      overlay.remove();
      delete el.dataset["roll"];
    };
    const timer = setTimeout(done, ROLL_MS);
    return () => {
      clearTimeout(timer);
      done();
    };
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
    for (const i of fresh) ref.current?.children[i]?.animate?.([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 180, easing: EASE });
  }, [id]);
}

/** Where a running animation has an element right now, so the next one can set out from there. */
const shiftOf = (el: Element, pseudo?: string) => {
  const style = getComputedStyle(el, pseudo);
  const m = new DOMMatrixReadOnly(style.transform);
  return { x: m.m41, y: m.m42, width: parseFloat(style.width) };
};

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
    const at = shiftOf(from, "::after");
    to.animate([{ transform: `translateX(${from.offsetLeft + at.x - to.offsetLeft}px)`, width: `${at.width}px` }, { transform: "none", width: `${to.offsetWidth}px` }], { duration: 280, easing: EASE, pseudoElement: "::after" });
    // From 0.4: a panel that starts from nothing reads as a blink.
    document.getElementById(to.getAttribute("aria-controls") ?? "")?.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 140, easing: "ease-out" });
  }, [selected]);
}

let sliding = false;
/** True while a slider is held. */
export const isSliding = (): boolean => sliding;

const slid = (share: number, dir: number) => `translateX(${(share - 1) * 100 * dir}%)`;

/**
 * Rows that change places travel there with their bars, and new ones fade in. A list that was not on
 * screen has no places to leave. Bars move here too, because a row that changes places in the page
 * loses its CSS transitions.
 */
export function useReorder(ref: RefObject<HTMLElement | null>, keys: readonly string[], shares: readonly number[]): void {
  const moves = useMoves();
  const places = useRef<ReadonlyMap<string, readonly [top: number, share: number]>>(undefined);
  useBeforePaint(() => {
    const list = ref.current;
    const before = places.current;
    places.current = undefined;
    if (!list?.offsetParent) return;
    const rows = [...list.children] as HTMLElement[];
    const tops = rows.map((row) => row.offsetTop - list.offsetTop);
    places.current = new Map(keys.map((k, i) => [k, [tops[i]!, shares[i]!] as const]));
    if (!before || !moves()) return;
    const dir = getComputedStyle(list).direction === "rtl" ? -1 : 1;
    rows.forEach((row, i) => {
      const was = before.get(keys[i]!);
      if (!was) {
        row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
        return;
      }
      const by = was[0] + shiftOf(row).y - tops[i]!;
      if (by) row.animate([{ transform: `translateY(${by}px)` }, { transform: "none" }], { duration: 360, easing: EASE });
      const bar = row.querySelector("[data-bar]");
      if (bar && was[1] !== shares[i]) bar.animate([{ transform: bar.getAnimations().length ? `translateX(${shiftOf(bar).x}px)` : slid(was[1], dir) }, { transform: slid(shares[i]!, dir) }], { duration: 360, easing: EASE });
    });
  }, [JSON.stringify([keys, shares])]);
}

const places = (n: number): number => {
  const [digits = "", power = "0"] = String(n).split("e");
  return Math.max(0, (digits.split(".")[1]?.length ?? 0) - Number(power));
};
/** Clears the dust of adding decimals: 0.1 + 0.2 is 0.3, and a large whole number keeps every digit. */
export const onGrid = (value: number, min: number, step: number): number => Number(value.toFixed(Math.min(100, Math.max(places(min), places(step)))));

const GLIDE_MS = 240;

/**
 * A range input whose thumb follows the finger exactly and comes to rest on a step. Only real steps
 * are ever reported: between them, the thumb moves and the value does not. Keys and assistive
 * technology meet a plain stepped input, because the step is lifted only while the thumb travels.
 */
export function useGlide(ref: RefObject<HTMLInputElement | null>, value: number, min: number, max: number, step: number) {
  const moves = useMoves();
  const g = useRef({ shown: value, target: value, raw: value, frame: 0, min, max, step, fresh: false, drop: undefined as (() => void) | undefined }).current;
  const show = (el: HTMLInputElement, v: number) => {
    g.shown = v;
    // Fewer digits than the browser keeps, so it reads back the same: otherwise React takes a thumb
    // still gliding at release for a new choice.
    el.value = String(Number(v.toPrecision(14)));
    el.style.setProperty("--prg-fill", `${100 * Math.min(1, Math.max(0, (v - g.min) / (g.max - g.min || 1)))}%`);
  };
  const halt = () => {
    cancelAnimationFrame(g.frame);
    g.frame = 0;
  };
  const rest = (el: HTMLInputElement) => {
    halt();
    el.step = String(g.step);
    show(el, g.target);
  };
  /** Travels from where the thumb is to `to()`, which may itself be moving. */
  const travel = (el: HTMLInputElement, to: () => number) => {
    halt();
    const from = g.shown;
    const start = performance.now();
    el.step = "any";
    show(el, from);
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / GLIDE_MS);
      show(el, from + (to() - from) * (1 - (1 - t) ** 4));
      if (t < 1) g.frame = requestAnimationFrame(tick);
      else if (g.drop) g.frame = 0;
      else rest(el);
    };
    g.frame = requestAnimationFrame(tick);
  };
  useBeforePaint(() => {
    const el = ref.current;
    Object.assign(g, { min, max, step, target: value });
    if (!el) return;
    if (g.drop) show(el, g.shown);
    else if (g.shown === value || !moves()) rest(el);
    else travel(el, () => g.target);
  }, [value, min, max, step]);
  useEffect(
    () => () => {
      g.drop?.();
      halt();
    },
    [g],
  );
  return {
    /** Takes what the input says and returns the step it stands for. */
    read(raw: number): number {
      const last = Math.floor((max - min) / step + 1e-9);
      const next = onGrid(min + Math.min(Math.max(Math.round((raw - min) / step), 0), last) * step, min, step);
      const el = ref.current;
      if (g.drop && el) {
        const far = g.fresh && (Math.abs(raw - g.shown) / (max - min)) * el.clientWidth > 2;
        g.fresh = false;
        g.raw = raw;
        g.target = next;
        // A press beside the thumb brings it over; from then on it is under the finger.
        if (g.frame) show(el, g.shown);
        else if (far && moves()) travel(el, () => g.raw);
        else show(el, raw);
      }
      return next;
    },
    onPointerDown(e: { readonly button: number; readonly pointerId: number }) {
      const el = ref.current;
      if (!el || e.button > 0 || g.drop) return;
      halt();
      g.fresh = true;
      // Pressed on the thumb, the input says nothing until it moves: then it is under the finger already.
      el.addEventListener("pointermove", () => (g.fresh = false), { once: true, capture: true });
      el.step = "any";
      const release = (up: PointerEvent) => {
        if (up.pointerId !== e.pointerId) return;
        g.drop?.();
        if (moves()) travel(el, () => g.target);
        else rest(el);
      };
      sliding = true;
      g.drop = () => {
        g.drop = undefined;
        sliding = false;
        removeEventListener("pointerup", release);
        removeEventListener("pointercancel", release);
      };
      addEventListener("pointerup", release);
      addEventListener("pointercancel", release);
    },
    onKeyDown() {
      if (!ref.current || !(g.frame || g.drop)) return;
      g.drop?.();
      rest(ref.current);
    },
  };
}
