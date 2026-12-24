/**
 * Motion that only follows a reader's hand or a changed order: a slider that glides to its step, and
 * rows that travel to their new places. Loaded with the components that use it, not in the first load.
 */
import { useEffect, useRef, type RefObject } from "react";
import type { motionKit } from "./motion.js";

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

const places = (n: number): number => {
  const [digits = "", power = "0"] = String(n).split("e");
  return Math.max(0, (digits.split(".")[1]?.length ?? 0) - Number(power));
};
/** Clears the dust of adding decimals: 0.1 + 0.2 is 0.3, and a large whole number keeps every digit. */
export const onGrid = (value: number, min: number, step: number): number => Number(value.toFixed(Math.min(100, Math.max(places(min), places(step)))));

/** Where a running animation has an element right now, so the next one can set out from there. */
const shiftOf = (el: Element, pseudo?: string) => {
  const style = getComputedStyle(el, pseudo);
  const m = new DOMMatrixReadOnly(style.transform);
  return { x: m.m41, y: m.m42, width: parseFloat(style.width) };
};

/** A longer table is not read through on every change. */
const MARKED_ROWS = 100;
const said = new WeakMap<Element, readonly (string | null)[]>();

/** Takes what it shares with the first load rather than importing it. See motionKit. */
export function glideMotion(kit: typeof motionKit) {
  const { ROLL_MS, hold, useBeforePaint, useMoves } = kit;
  kit.slide = (from, to) => {
    const at = shiftOf(from, "::after");
    to.animate([{ transform: `translateX(${from.offsetLeft + at.x - to.offsetLeft}px)`, width: `${at.width}px` }, { transform: "none", width: `${to.offsetWidth}px` }], { duration: 280, easing: EASE, pseudoElement: "::after" });
    // From 0.4: a panel that starts from nothing reads as a blink.
    document.getElementById(to.getAttribute("aria-controls") ?? "")?.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 140, easing: "ease-out" });
  };
  kit.settle = (rows, before, keys, moves) => {
    const all = [...(rows ?? [])];
    const changed: Element[] = [];
    let cells = 0;
    // What each cell said is kept with its row, so a row that only moved has not changed.
    if (all.length <= MARKED_ROWS)
      for (const row of all) {
        const was = said.get(row);
        const now = [...row.children].map((cell) => cell.textContent);
        said.set(row, now);
        cells += now.length;
        if (was?.length === now.length) now.forEach((text, i) => text !== was[i] && changed.push(row.children[i]!));
      }
    if (!before || !moves) return;
    // With most of it different this is another table, and marking all of it would point at nothing.
    if (changed.length <= cells / 2) for (const cell of changed) cell.animate?.([{ backgroundColor: "color-mix(in srgb, var(--prg-accent) 16%, transparent)" }, {}], { duration: 700, easing: "ease-out" });
    const fresh = keys.flatMap((k, i) => (before.has(k) ? [] : [rows?.[i]]));
    // More new rows than this are simply there.
    if (fresh.length > 30) return;
    for (const row of fresh) row?.animate?.([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 180, easing: EASE });
  };
  kit.roll = (el, was, text, up) => {
    const overlay = document.createElement("span");
    overlay.className = "prg-roll";
    overlay.setAttribute("aria-hidden", "true");
    overlay.style.setProperty("--prg-from", up ? "1" : "-1");
    // Digit by digit only between figures of one length: with a digit more or less, "10,990" would pass
    // through "0,990". Those change whole. The characters are drawn by CSS from attributes: they are
    // not text a reader could select, search or hear twice.
    const alike = was.length === text.length;
    (alike ? [...text] : [text]).forEach((char, i) => {
      const column = document.createElement("i");
      const old = alike ? was[i] : "";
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
  };

  const slid = (share: number, dir: number) => `translateX(${(share - 1) * 100 * dir}%)`;

  /**
   * Rows that change places travel there with their bars, and new ones fade in. A list that was not on
   * screen has no places to leave. Bars move here too, because a row that changes places in the page
   * loses its CSS transitions.
   */
  function useReorder(ref: RefObject<HTMLElement | null>, keys: readonly string[], shares: readonly number[]): void {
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

  const GLIDE_MS = 240;

  /**
   * A range input whose thumb follows the finger exactly and comes to rest on a step. Only real steps
   * are ever reported: between them, the thumb moves and the value does not. Keys and assistive
   * technology meet a plain stepped input, because the step is lifted only while the thumb travels.
   */
  function useGlide(ref: RefObject<HTMLInputElement | null>, value: number, min: number, max: number, step: number) {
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
        hold(true);
        g.drop = () => {
          g.drop = undefined;
          hold(false);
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

  return { useReorder, useGlide };
}
