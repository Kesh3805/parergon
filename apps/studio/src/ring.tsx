/**
 * A frame made of characters. An answer's own plan runs around it: loose while it is only text, and
 * solid once the engine has accepted it. Drawn on one canvas, which rests as soon as nothing moves.
 */
import { useEffect, useLayoutEffect, useRef } from "react";

export interface RingProps {
  /** What runs around the frame, repeated or cut to fill it. Given as parts, each gets the share `sharesOf` says. */
  readonly text: string | readonly string[];
  /** How much has arrived, and how much of that is set, from 0 to 1. */
  readonly wrote: number;
  readonly set: number;
  /** Shares of the way round that were refused: they stay characters. */
  readonly refused?: readonly (readonly [number, number])[] | undefined;
  /** Words in `text` to pick out, such as the pointer whose value is moving. */
  readonly lit?: string | undefined;
  readonly band?: number;
  readonly size?: number;
  readonly radius?: number;
  /** Milliseconds for a full turn. */
  readonly duration?: number;
  /** Anything that changes the colours. */
  readonly look?: string;
}

const FONT = '"Geist Mono Variable", ui-monospace, monospace';
/** The same character always leans the same way. */
const rough = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (t: number) => 1 - (1 - t) ** 3;
/** Characters from the first that tightens to the last that has set. */
const SOFT = 16;

/** Where each part ends on the way round, from 0 to 1, by its length: a long one counts for less than it has, a short one for more. */
export function sharesOf(parts: readonly string[]): number[] {
  const sizes = parts.map((p) => Math.max(12, Math.min(900, p.length)));
  const all = sizes.reduce((n, s) => n + s, 0);
  let sum = 0;
  return sizes.map((s) => (sum += s) / all);
}

/** Exactly `n` characters: cut, with a gap where it was, or repeated. */
const fill = (text: string, n: number) => (text.length > n ? text.slice(0, Math.max(0, n - 1)).padEnd(n) : `${text}   `.repeat(Math.ceil(n / (text.length + 3))).slice(0, n));
const around = (text: string | readonly string[], n: number) => {
  if (typeof text === "string") return fill(text, n);
  const ends = sharesOf(text).map((s) => Math.round(s * n));
  // Neighbouring words are cut as one sentence. Cut one by one, they would run together.
  let out = "";
  for (let i = 0; i < text.length; ) {
    let j = i + 1;
    if (!/^[{[]/.test(text[i]!)) while (j < text.length && !/^[{[]/.test(text[j]!)) j++;
    out += fill(text.slice(i, j).join(""), ends[j - 1]! - (ends[i - 1] ?? 0));
    i = j;
  }
  return out;
};

/** Where a distance along a rounded rectangle falls, starting after the top left corner and going clockwise. */
export function along(w: number, h: number, r: number, inset: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2) - inset);
  const a = Math.max(0, w - 2 * inset - 2 * radius);
  const b = Math.max(0, h - 2 * inset - 2 * radius);
  const q = (Math.PI * radius) / 2;
  const left = inset + radius;
  const top = inset + radius;
  const sides = [a, q, b, q, a, q, b, q];
  const total = sides.reduce((n, s) => n + s, 0);
  const turn = (cx: number, cy: number, from: number, s: number) => {
    const angle = from + s / (radius || 1);
    return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle), angle: angle + Math.PI / 2 };
  };
  const at = (distance: number) => {
    let s = ((distance % total) + total) % total;
    let side = 0;
    while (side < 7 && s > sides[side]!) s -= sides[side++]!;
    switch (side) {
      case 0:
        return { x: left + s, y: inset, angle: 0 };
      case 1:
        return turn(left + a, top, -Math.PI / 2, s);
      case 2:
        return { x: w - inset, y: top + s, angle: Math.PI / 2 };
      case 3:
        return turn(left + a, top + b, 0, s);
      case 4:
        return { x: left + a - s, y: h - inset, angle: Math.PI };
      case 5:
        return turn(left, top + b, Math.PI / 2, s);
      case 6:
        return { x: inset, y: top + b - s, angle: -Math.PI / 2 };
      default:
        return turn(left, top, Math.PI, s);
    }
  };
  return { total, at, radius };
}

export function Ring({ text, wrote, set, refused, lit, band = 22, size = 11, radius = 40, duration = 1600, look }: RingProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const want = useRef({ text, wrote, set, refused, lit, duration });
  want.current = { text, wrote, set, refused, lit, duration };
  const now = useRef({ wrote: 0, set: 0, lit: 0, litWord: undefined as string | undefined });
  const wake = useRef(() => {});

  useLayoutEffect(() => {
    const el = canvas.current!;
    const box = el.parentElement!;
    const g = el.getContext("2d");
    if (!g) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0;
    let h = 0;
    let frame = 0;
    let last = 0;
    let colors = { band: "", loose: "", etched: "", refused: "", lit: "", litInk: "" };
    const dress = () => {
      const css = getComputedStyle(el);
      const v = (name: string) => css.getPropertyValue(`--ring-${name}`).trim();
      colors = { band: v("band"), loose: v("loose"), etched: v("etched"), refused: v("refused"), lit: v("lit"), litInk: v("lit-ink") };
    };

    const draw = () => {
      const { text, refused = [] } = want.current;
      const { wrote, set, lit, litWord } = now.current;
      const path = along(w, h, radius, band / 2);
      g.clearRect(0, 0, w, h);
      if (text.length === 0 || path.total <= 0) return;
      g.font = `500 ${size}px ${FONT}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      const n = Math.max(1, Math.round(path.total / (size * 0.64)));
      const cell = path.total / n;
      const source = around(text, n);
      const front = set * (n + SOFT);

      const strip = (from: number, to: number, color: string, width: number) => {
        if (to - from < 1) return;
        const all = to - from >= path.total - 1;
        const cap = all ? 0 : width / 2;
        g.beginPath();
        g.roundRect(band / 2, band / 2, w - band, h - band, path.radius);
        g.strokeStyle = color;
        g.lineWidth = width;
        g.lineCap = all ? "butt" : "round";
        g.setLineDash(all ? [] : [Math.max(0.1, to - from - 2 * cap), path.total * 2]);
        g.lineDashOffset = -(from + cap);
        g.stroke();
        g.setLineDash([]);
      };

      // The solid part, in one stroke for each run that was accepted.
      const solid = Math.max(0, Math.min(n, front - SOFT / 2)) * cell;
      let from = 0;
      for (const [a, b] of [...refused, [1, 1] as const]) {
        strip(from, Math.min(solid, a * path.total), colors.band, band);
        from = b * path.total;
      }

      const spans: [number, number][] = [];
      if (litWord && lit > 0.01) for (let i = source.indexOf(litWord); i >= 0; i = source.indexOf(litWord, i + 1)) spans.push([i, i + litWord.length]);
      g.globalAlpha = lit;
      for (const [a, b] of spans) if (a * cell < solid) strip((a - 0.9) * cell, (b + 0.9) * cell, colors.lit, band - 6);

      for (let i = 0; i < n; i++) {
        const char = source[i]!;
        const here = clamp((wrote * (n + 10) - i) / 10);
        if (char === " " || here === 0) continue;
        const no = refused.some(([a, b]) => i / n >= a && i / n < b);
        const t = no ? 0 : clamp((front - i) / SOFT);
        const loose = (1 - ease(clamp(t * 2))) * (no ? 1.7 : 1);
        const inked = clamp(t * 2 - 1);
        const p = path.at((i + 0.5) * cell);
        const off = loose * rough(i, 1) * band * 0.13 + (1 - ease(here)) * band * 0.5;
        const isLit = lit > 0.5 && inked === 1 && spans.some(([a, b]) => i >= a && i < b);
        g.save();
        g.translate(p.x + Math.sin(p.angle) * off, p.y - Math.cos(p.angle) * off);
        g.rotate(p.angle + loose * rough(i, 2) * 0.12);
        g.globalAlpha = here * Math.abs(inked * 2 - 1);
        g.fillStyle = no ? colors.refused : isLit ? colors.litInk : inked > 0.5 ? colors.etched : colors.loose;
        g.fillText(char, 0, 0.5);
        g.restore();
      }
      g.globalAlpha = 1;
    };

    const tick = (time: number) => {
      const step = Math.min(50, Math.max(0, time - last));
      last = time;
      const s = now.current;
      const t = want.current;
      // Steady along the way, slower as it closes in. Never backwards: that is a new start, not a move.
      const move = (from: number, to: number, pace: number) => (still.matches || to < from ? to : Math.min(to, from + (step / pace) * Math.min(1, 0.15 + (to - from) * 5)));
      s.wrote = move(s.wrote, t.wrote, t.duration * 0.6);
      // It sets behind what has been written, so the characters are seen before the frame is.
      s.set = move(s.set, still.matches ? t.set : Math.min(t.set, s.wrote >= t.wrote ? 1 : Math.max(0, s.wrote - 0.2)), t.duration);
      if (t.lit) s.litWord = t.lit;
      const glow = t.lit ? 1 : 0;
      s.lit = still.matches ? glow : s.lit + Math.sign(glow - s.lit) * Math.min(Math.abs(glow - s.lit), step / 160);
      draw();
      frame = s.wrote !== t.wrote || s.set !== t.set || s.lit !== glow ? requestAnimationFrame(tick) : 0;
    };
    wake.current = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const fit = () => {
      w = box.clientWidth;
      h = box.clientHeight;
      // A tall answer on a sharp screen would ask for more pixels than phones allow one canvas.
      const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(16e6 / Math.max(1, w * h)));
      el.width = Math.round(w * ratio);
      el.height = Math.round(h * ratio);
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      dress();
      draw();
    };
    const sized = new ResizeObserver(fit);
    sized.observe(box);
    const dark = matchMedia("(prefers-color-scheme: dark)");
    dark.addEventListener("change", fit);
    void document.fonts?.load(`500 12px ${FONT}`).then(fit, () => undefined);
    wake.current();
    return () => {
      cancelAnimationFrame(frame);
      sized.disconnect();
      dark.removeEventListener("change", fit);
    };
  }, [band, size, radius, look]);

  useEffect(() => wake.current(), [text, wrote, set, refused, lit]);
  return <canvas ref={canvas} className="ring" aria-hidden="true" />;
}
