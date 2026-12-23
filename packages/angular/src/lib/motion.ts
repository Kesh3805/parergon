/**
 * Motion for things that change after they have arrived, the same as React's: the pill slides to the
 * option picked, a slider's thumb rests on a step, a row travels to its new place, a figure rolls.
 *
 * All of it runs on the Web Animations API or a short-lived overlay, so the page afterwards is what a
 * fresh render gives. A first render moves nothing, and neither does a reader who asked for less motion.
 */
import { afterRenderEffect, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, type Signal } from "@angular/core";
import { PRG_CONTEXT } from "./context.js";

export const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const ROLL_MS = 220;
const GLIDE_MS = 240;

export const still = (): boolean => typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Whether a part may move now: not for a reader who asked for less, nor where the message has motion off or is on its first render. */
export function moving(): () => boolean {
  const context = inject(PRG_CONTEXT, { optional: true });
  return () => !still() && (context?.arrival.moves() ?? true);
}

/** Where a running animation has an element right now, so the next one can set out from there. */
const shiftOf = (el: Element, pseudo?: string) => {
  const style = getComputedStyle(el, pseudo);
  const m = new DOMMatrixReadOnly(style.transform);
  return { x: m.m41, y: m.m42, width: parseFloat(style.width) };
};

/** The pill behind tabs or options slides to the one picked, and a tab's panel fades in. At rest both are plain CSS. */
export function pillSlide(list: Signal<ElementRef<HTMLElement> | undefined>, selected: Signal<number>): void {
  const moves = moving();
  let last: number | undefined;
  afterRenderEffect({
    mixedReadWrite: () => {
      const el = list()?.nativeElement;
      const at = selected();
      const from = el?.children[last ?? at] as HTMLElement | undefined;
      const to = el?.children[at] as HTMLElement | undefined;
      last = at;
      // Where the options scroll, the one picked is in view.
      if (el && to && el.scrollWidth > el.clientWidth) el.scrollLeft = to.offsetLeft - el.offsetLeft - (el.clientWidth - to.offsetWidth) / 2;
      if (!from || !to || from === to || !to.animate || !moves()) return;
      const was = shiftOf(from, "::after");
      to.animate([{ transform: `translateX(${from.offsetLeft + was.x - to.offsetLeft}px)`, width: `${was.width}px` }, { transform: "none", width: `${to.offsetWidth}px` }], { duration: 280, easing: EASE, pseudoElement: "::after" });
      // From 0.4: a panel that starts from nothing reads as a blink.
      document.getElementById(to.getAttribute("aria-controls") ?? "")?.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 140, easing: "ease-out" });
    },
  });
}

const slid = (share: number, dir: number) => `translateX(${(share - 1) * 100 * dir}%)`;

/** Rows that change places travel there with their bars, and new ones fade in. */
export function reorder(ref: Signal<ElementRef<HTMLElement> | undefined>, order: Signal<{ readonly keys: readonly string[]; readonly shares: readonly number[] }>): void {
  const moves = moving();
  let places: ReadonlyMap<string, readonly [top: number, share: number]> | undefined;
  let shown = "";
  afterRenderEffect({
    mixedReadWrite: () => {
      const list = ref()?.nativeElement;
      const { keys, shares } = order();
      const now = JSON.stringify([keys, shares]);
      if (now === shown && list) return;
      shown = now;
      const before = places;
      places = undefined;
      // A list that is not on screen has no places to leave.
      if (!list?.offsetParent) return;
      const rows = [...list.children] as HTMLElement[];
      const tops = rows.map((row) => row.offsetTop - list.offsetTop);
      places = new Map(keys.map((k, i) => [k, [tops[i]!, shares[i]!] as const]));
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
    },
  });
}

/** Rows that join a table already on screen fade in where they belong. Rows already there do not move, and many at once are simply there. */
export function newRows(ref: Signal<ElementRef<HTMLElement> | undefined>, keys: Signal<readonly string[]>): void {
  const moves = moving();
  let known: ReadonlySet<string> | undefined;
  afterRenderEffect({
    write: () => {
      const now = keys();
      const before = known;
      known = new Set(now);
      if (!before || !moves()) return;
      const rows = ref()?.nativeElement.children;
      const fresh = now.flatMap((k, i) => (before.has(k) ? [] : [rows?.[i]]));
      if (fresh.length > 30) return;
      for (const row of fresh) row?.animate?.([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 180, easing: EASE });
    },
  });
}

/**
 * A figure that rolls the digits that changed and leaves the rest alone. It never passes through a
 * value in between, because every figure shown has to be a real one.
 */
@Component({
  selector: "span[prgFigure]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-figure", "[style.--prg-chars]": "text().length" },
  template: `{{ text() }}`,
})
export class PrgFigure {
  readonly value = input.required<number>({ alias: "prgFigure" });
  /** The number as it is written, without its unit. */
  readonly text = input.required<string>();

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const moves = moving();
    let last: { readonly text: string; readonly value: number; readonly at: number } | undefined;
    afterRenderEffect({
      write: (cleanup) => {
        const text = this.text();
        const value = this.value();
        const from = last;
        if (from?.text === text) return;
        const now = performance.now();
        last = { text, value, at: from ? now : -Infinity };
        if (!from || now - from.at < ROLL_MS || !moves()) return;
        const overlay = document.createElement("span");
        overlay.className = "prg-roll";
        overlay.setAttribute("aria-hidden", "true");
        overlay.style.setProperty("--prg-from", value > from.value ? "1" : "-1");
        // Digit by digit only between figures of one length: with a digit more or less, "10,990" would
        // pass through "0,990". The characters are drawn by CSS from attributes, so nothing is read twice.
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
        cleanup(() => {
          clearTimeout(timer);
          done();
        });
      },
    });
  }
}

const places = (n: number): number => {
  const [digits = "", power = "0"] = String(n).split("e");
  return Math.max(0, (digits.split(".")[1]?.length ?? 0) - Number(power));
};
/** Clears the dust of adding decimals: 0.1 + 0.2 is 0.3, and a large whole number keeps every digit. */
export const onGrid = (value: number, min: number, step: number): number => Number(value.toFixed(Math.min(100, Math.max(places(min), places(step)))));

export interface Range {
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** How many sliders are held just now: a chart keeps its scale while one is. */
let held = 0;
export const isSliding = (): boolean => held > 0;

/**
 * A range input whose thumb follows the finger exactly and comes to rest on a step. Only real steps
 * are ever reported: between them, the thumb moves and the value does not. Keys and assistive
 * technology meet a plain stepped input, because the step is lifted only while the thumb travels.
 */
export class Glide {
  private readonly el: () => HTMLInputElement | undefined;
  private range: Range = { value: 0, min: 0, max: 1, step: 1 };
  private shown = 0;
  private target = 0;
  private raw = 0;
  private frame = 0;
  private fresh = false;
  private started = false;
  private drop: (() => void) | undefined;
  private readonly moves = moving();

  constructor(ref: Signal<ElementRef<HTMLInputElement> | undefined>, range: Signal<Range>) {
    this.el = () => ref()?.nativeElement;
    afterRenderEffect({ mixedReadWrite: () => this.follow(ref()?.nativeElement, range()) });
    inject(DestroyRef).onDestroy(() => {
      this.drop?.();
      this.halt();
    });
  }

  private follow(el: HTMLInputElement | undefined, range: Range): void {
    this.range = range;
    this.target = range.value;
    if (!el) return;
    if (this.drop) this.show(el, this.shown);
    else if (!this.started || this.shown === range.value || !this.moves()) this.rest(el);
    else this.travel(el, () => this.target);
    this.started = true;
  }

  private show(el: HTMLInputElement, v: number): void {
    const { min, max } = this.range;
    this.shown = v;
    el.value = String(Number(v.toPrecision(14)));
    el.style.setProperty("--prg-fill", `${100 * Math.min(1, Math.max(0, (v - min) / (max - min || 1)))}%`);
  }

  private halt(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private rest(el: HTMLInputElement): void {
    this.halt();
    el.step = String(this.range.step);
    this.show(el, this.target);
  }

  /** Travels from where the thumb is to `to()`, which may itself be moving. */
  private travel(el: HTMLInputElement, to: () => number): void {
    this.halt();
    const from = this.shown;
    const start = performance.now();
    el.step = "any";
    this.show(el, from);
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / GLIDE_MS);
      this.show(el, from + (to() - from) * (1 - (1 - t) ** 4));
      if (t < 1) this.frame = requestAnimationFrame(tick);
      else if (this.drop) this.frame = 0;
      else this.rest(el);
    };
    this.frame = requestAnimationFrame(tick);
  }

  /** Takes what the input says and returns the step it stands for. */
  read(raw: number): number {
    const { min, max, step } = this.range;
    const last = Math.floor((max - min) / step + 1e-9);
    const next = onGrid(min + Math.min(Math.max(Math.round((raw - min) / step), 0), last) * step, min, step);
    const el = this.el();
    if (this.drop && el) {
      const far = this.fresh && (Math.abs(raw - this.shown) / (max - min)) * el.clientWidth > 2;
      this.fresh = false;
      this.raw = raw;
      this.target = next;
      // A press beside the thumb brings it over; from then on it is under the finger.
      if (this.frame) this.show(el, this.shown);
      else if (far && this.moves()) this.travel(el, () => this.raw);
      else this.show(el, raw);
    }
    return next;
  }

  press(e: PointerEvent): void {
    const el = this.el();
    if (!el || e.button > 0 || this.drop) return;
    this.halt();
    this.fresh = true;
    // Pressed on the thumb, the input says nothing until it moves: then it is under the finger already.
    el.addEventListener("pointermove", () => (this.fresh = false), { once: true, capture: true });
    el.step = "any";
    const release = (up: PointerEvent) => {
      if (up.pointerId !== e.pointerId) return;
      this.drop?.();
      if (this.moves()) this.travel(el, () => this.target);
      else this.rest(el);
    };
    held++;
    this.drop = () => {
      this.drop = undefined;
      held--;
      removeEventListener("pointerup", release);
      removeEventListener("pointercancel", release);
    };
    addEventListener("pointerup", release);
    addEventListener("pointercancel", release);
  }

  key(): void {
    const el = this.el();
    if (!el || !(this.frame || this.drop)) return;
    this.drop?.();
    this.rest(el);
  }
}
