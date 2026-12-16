/**
 * Motion for things that change after they have arrived. Each piece here answers one event: a figure
 * got a new value, a row was added, another tab was picked. A render on its own moves nothing.
 *
 * All of it runs on the Web Animations API or a short-lived overlay outside React's tree, so nothing
 * renders twice, the message state never knows, and the DOM afterwards is what a fresh render gives.
 */
import { useContext, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { ArrivalContext } from "./arrival.js";

export const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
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
    // Columns line up from the right, so thousands stay over thousands. The characters are drawn by
    // CSS from attributes: they are not text a reader could select, search or hear twice.
    [...text].forEach((char, i) => {
      const column = document.createElement("i");
      const old = from.text[from.text.length - text.length + i];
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

/** The line under the tabs slides to the one picked, and its panel fades in. At rest both are plain CSS. */
export function useTabSlide(list: RefObject<HTMLElement | null>, selected: number): void {
  const moves = useMoves();
  const last = useRef(selected);
  useBeforePaint(() => {
    const tabs = list.current?.children;
    const from = tabs?.[last.current] as HTMLElement | undefined;
    const to = tabs?.[selected] as HTMLElement | undefined;
    last.current = selected;
    if (!from || !to || from === to || !to.animate || !moves()) return;
    to.animate(
      [{ transform: `translateX(${from.offsetLeft - to.offsetLeft}px)`, width: `${from.offsetWidth}px` }, { transform: "none", width: `${to.offsetWidth}px` }],
      { duration: 220, easing: EASE, pseudoElement: "::after" },
    );
    document.getElementById(to.getAttribute("aria-controls") ?? "")?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
  }, [selected]);
}
