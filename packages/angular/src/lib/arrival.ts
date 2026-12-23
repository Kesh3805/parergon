/**
 * Arrival motion, as in React. What lands while an answer streams settles in; everything else is simply
 * there: a conversation reopened, the first render. Which block moves is decided here, and drawn by the
 * stylesheet, which also honours a reader's wish for less motion.
 */
import { afterRenderEffect, InjectionToken, type Signal } from "@angular/core";
import type { PrgArrival } from "./context.js";

/** Longer than the last delay plus the longest animation in the stylesheet. */
const SETTLED_MS = 1600;
/** Blocks cascade in order, but the last never waits for a long queue. */
const MAX_STEPS = 6;
/** Containers with no look of their own: their children arrive, not they. */
const LAYOUT = new Set(["Stack", "Row", "Grid"]);

export class Arrival implements PrgArrival {
  /** Off until the first render is over. */
  live = false;
  private marked: HTMLElement[] = [];

  constructor(
    private readonly on: () => boolean,
    private readonly streaming: () => boolean,
  ) {}

  moves(): boolean {
    return this.live && this.on();
  }

  mark(el: HTMLElement): void {
    if (!this.moves() || !this.streaming()) return;
    // One render marks its blocks in one go, so they cascade together.
    if (this.marked.length === 0) queueMicrotask(() => this.pass());
    el.style.setProperty("--prg-step", String(Math.min(this.marked.length, MAX_STEPS)));
    el.setAttribute("data-prg-arrive", "");
    this.marked.push(el);
  }

  private pass(): void {
    const marked = this.marked;
    this.marked = [];
    // The mark goes once it has played, or showing a hidden panel again would replay it.
    setTimeout(() => {
      for (const el of marked) {
        el.removeAttribute("data-prg-arrive");
        el.style.removeProperty("--prg-step");
        if (!el.getAttribute("style")) el.removeAttribute("style");
      }
    }, SETTLED_MS);
  }
}

/** The nearest node that arrives as one piece. */
export interface PrgUnit {
  settledUnit(): { readonly settled: boolean } | undefined;
}
export const PRG_UNIT = new InjectionToken<PrgUnit>("PrgUnit");

/** Marks a node when it lands, and again when its placeholder gives way to the real thing. A card arrives as one piece, with what it holds. */
export function arrives(el: HTMLElement, arrival: PrgArrival | undefined, parent: PrgUnit | null, type: Signal<string | undefined>, pending: Signal<boolean>): PrgUnit {
  const own = { settled: false };
  const layout = () => LAYOUT.has(type() ?? "");
  // Phases run one after the other over the whole page: every node unsettles, then every node asks, then all settle.
  afterRenderEffect({
    earlyRead: () => {
      own.settled = false;
      return `${type()}|${pending()}`;
    },
    write: (key) => {
      key();
      const unit = parent?.settledUnit();
      if (type() !== undefined && !layout() && (!unit || unit.settled)) arrival?.mark(el);
    },
    read: () => {
      type();
      pending();
      own.settled = true;
    },
  });
  return { settledUnit: () => (layout() ? parent?.settledUnit() : own) };
}
