/** Flat ribbons between two places on the page, on one canvas. They glide to where they belong, and at rest nothing is drawn. */

/** Red is the app's data, in two shades so that neighbours tell apart. Pale is the model's sentence, grey what it types out. */
export type Tone = "deep" | "red" | "pale" | "grey";

/** One end is `a`, the other `b`: how far along, where across, and how wide there. In pixels of the canvas's box. */
export interface Strip {
  /** A strip that keeps its key moves to its new place. */
  readonly key: string;
  readonly a: readonly [along: number, across: number, wide: number];
  readonly b: readonly [along: number, across: number, wide: number];
  readonly tone: Tone;
  /** How far it narrows in the middle, 0 to 1. A strip whose width is a measurement does not. */
  readonly pinch?: number;
  /** Sideways swing, in pixels, for a strip with both ends level. */
  readonly drift?: number;
  /** How much of it there is, 0 to 1. Less than 1 stops short. */
  readonly reach?: number;
}

/** Everything about a strip that moves, each on its own spring. */
const enum V { A0, C0, W0, A1, C1, W1, Pinch, Drift, Reach, Shade, COUNT }
interface Live {
  key: string;
  tone: Tone;
  at: Float64Array;
  speed: Float64Array;
  to: Float64Array;
  /** Set when it is to be taken away once it has drawn back. */
  gone: boolean;
  /** Milliseconds before it starts to grow. */
  wait: number;
}

const STEPS = 40;
/** Critically damped: quick, and never past its place. */
const MOVE = 15;
const GROW = 6.2;

const STOPS = [0, 0.22, 0.42, 0.66, 0.84, 1];
/** One highlight on the way, and the same shade at both ends. */
const TONES = {
  light: {
    red: ["#7c1023", "#a01f38", "#c4465d", "#7a1326", "#8f1a30", "#7c1023"],
    deep: ["#4d0915", "#701022", "#a02a41", "#520b18", "#5d0c1b", "#4d0915"],
    pale: ["#e3bfc5", "#f0d6da", "#fbf0f1", "#dfb9c0", "#ecd0d5", "#e3bfc500"],
    grey: ["#8b979c", "#a9b3b7", "#ccd3d5", "#939fa4", "#98a4a8", "#8b979c"],
  },
  dark: {
    red: ["#94203a", "#b0304b", "#cc4c66", "#8a1f38", "#ae2f4a", "#94203a"],
    deep: ["#64122a", "#8b1f3a", "#b94560", "#64122a", "#7a1a32", "#64122a"],
    pale: ["#54303a", "#6d434e", "#8d5f6b", "#4a2a33", "#5f3843", "#54303a00"],
    grey: ["#4a565b", "#5d6a70", "#78868c", "#4c585d", "#536066", "#4a565b"],
  },
} as const;
const swing = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

export class Ribbons {
  private strips: Live[] = [];
  private readonly pen: CanvasRenderingContext2D | null;
  private frame = 0;
  private last = 0;
  private box = { width: 0, height: 0, ratio: 1 };
  private seen = true;
  private watch?: IntersectionObserver;
  down = false;
  dark = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly still: () => boolean) {
    this.pen = canvas.getContext("2d");
    if (typeof IntersectionObserver === "function") {
      this.watch = new IntersectionObserver(([entry]) => {
        this.seen = entry!.isIntersecting;
        if (this.seen) this.wake();
      }, { rootMargin: "80px" });
      this.watch.observe(canvas);
    }
  }

  end() {
    cancelAnimationFrame(this.frame);
    this.watch?.disconnect();
  }

  /** The canvas's own box. Reads nothing itself, so whoever measures the page does it once for all. */
  size(width: number, height: number) {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (width === this.box.width && height === this.box.height && ratio === this.box.ratio) return;
    this.box = { width, height, ratio };
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.wake();
  }

  /** Where the strips belong now. "unroll" is the first time, "move" goes there from wherever they are, "jump" is a resize. */
  set(strips: readonly Strip[], how: "unroll" | "move" | "jump", stagger = 36) {
    if (this.still()) how = "jump";
    const had = new Map(this.strips.map((s) => [s.key, s]));
    const next = strips.map((strip, i): Live => {
      const to = Float64Array.of(...strip.a, ...strip.b, strip.pinch ?? 0, strip.drift ?? 0, strip.reach ?? 1, 1);
      const old = had.get(strip.key);
      had.delete(strip.key);
      if (old) {
        to[V.Shade] = old.to[V.Shade]!;
        Object.assign(old, { to, gone: false, tone: strip.tone });
        // Its ends follow the page at once. One that is still growing goes on.
        if (how === "jump") for (let k = 0; k < (this.still() ? V.COUNT : V.Reach); k++) [old.at[k], old.speed[k]] = [to[k]!, 0];
        return old;
      }
      const at = to.slice();
      if (how !== "jump") at[V.Reach] = 0;
      return { key: strip.key, tone: strip.tone, at, speed: new Float64Array(V.COUNT), to, gone: false, wait: how === "unroll" ? i * stagger : 0 };
    });
    // One with no place any more draws back.
    if (how !== "jump")
      for (const old of had.values()) {
        old.gone = true;
        old.to[V.Reach] = 0;
        next.push(old);
      }
    this.strips = next;
    this.wake();
  }

  /** One strip stands out and the others step back; with no key, all are equal. */
  only(key: string | undefined) {
    for (const s of this.strips) s.to[V.Shade] = key === undefined || s.key === key ? 1 : 0.2;
    this.wake();
  }

  wake() {
    if (this.frame || !this.seen || !this.box.width) return;
    this.last = 0;
    this.frame = requestAnimationFrame(this.step);
  }

  private step = (now: number) => {
    const ms = this.last ? Math.min(48, now - this.last) : 16;
    this.last = now;
    const dt = ms / 1000;
    let moving = false;
    for (const s of this.strips) {
      if (s.wait > 0) {
        s.wait -= ms;
        moving = true;
        continue;
      }
      for (let k = 0; k < V.COUNT; k++) {
        // The exact path of a critically damped spring, so a slow frame lands where a fast one would.
        const rate = k === V.Reach && !s.gone ? GROW : MOVE;
        const d = s.at[k]! - s.to[k]!;
        const c = s.speed[k]! + rate * d;
        const fall = Math.exp(-rate * dt);
        s.at[k] = s.to[k]! + (d + c * dt) * fall;
        s.speed[k] = (s.speed[k]! - rate * c * dt) * fall;
        const small = k === V.Reach || k === V.Shade || k === V.Pinch ? 0.0008 : 0.05;
        if (Math.abs(s.at[k]! - s.to[k]!) > small || Math.abs(s.speed[k]!) > small * 8) moving = true;
        else [s.at[k], s.speed[k]] = [s.to[k]!, 0];
      }
    }
    this.strips = this.strips.filter((s) => !s.gone || s.at[V.Reach]! > 0.004);
    this.draw();
    this.frame = moving && this.seen ? requestAnimationFrame(this.step) : 0;
  };

  private draw() {
    const g = this.pen;
    if (!g) return;
    const { width, height, ratio } = this.box;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, width, height);
    for (const { at: v, tone } of this.strips) {
      if (v[V.Reach]! <= 0) continue;
      const one: [number, number][] = [];
      const two: [number, number][] = [];
      for (let i = 0; i <= STEPS; i++) {
        const t = (i / STEPS) * v[V.Reach]!;
        const q = swing(t);
        const hump = Math.sin(Math.PI * t);
        const mid = v[V.C0]! + (v[V.C1]! - v[V.C0]!) * q + v[V.Drift]! * Math.sin(2 * Math.PI * t) * hump;
        const half = ((v[V.W0]! + (v[V.W1]! - v[V.W0]!) * q) * (1 - v[V.Pinch]! * hump * hump)) / 2;
        const along = v[V.A0]! + (v[V.A1]! - v[V.A0]!) * t;
        one.push(this.down ? [mid - half, along] : [along, mid - half]);
        two.push(this.down ? [mid + half, along] : [along, mid + half]);
      }
      const [from, to] = [v[V.A0]!, v[V.A1]!];
      const fill = this.down ? g.createLinearGradient(0, from, 0, to) : g.createLinearGradient(from, 0, to, 0);
      TONES[this.dark ? "dark" : "light"][tone].forEach((color, i) => fill.addColorStop(STOPS[i]!, color));
      g.beginPath();
      for (const [x, y] of [...one, ...two.reverse()]) g.lineTo(x, y);
      g.closePath();
      g.globalAlpha = v[V.Shade]!;
      g.fillStyle = fill;
      // A soft shadow under the ones that carry data. It is not scaled with the drawing, so it is here.
      const cast = !this.down && tone !== "pale";
      g.shadowColor = cast ? (this.dark ? "rgb(0 0 0 / 42%)" : tone === "grey" ? "rgb(20 28 32 / 14%)" : "rgb(60 8 18 / 16%)") : "transparent";
      g.shadowBlur = cast ? 24 * ratio : 0;
      g.shadowOffsetY = cast ? 18 * ratio : 0;
      g.fill();
    }
  }
}
