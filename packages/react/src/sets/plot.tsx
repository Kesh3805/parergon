"use client";
/** What the analysis set draws with: a scale in round steps, a field of points in time order, and a slider. */
import { useId, useRef, useState, type ReactNode } from "react";
import { formatNumber, isCurrency } from "../catalog/format.js";
import { glideMotion } from "../glide.js";
import { motionKit } from "../motion.js";
import { fine, tidy, vars, type useCells } from "./shared.js";

const { useGlide } = glideMotion(motionKit);

export const share = (v: number, low: number, high: number) => (high > low ? Math.min(1, Math.max(0, (v - low) / (high - low))) : 0.5);
export const sum = (all: readonly number[]) => tidy(all.reduce((n, v) => n + v, 0));
export const signed = (v: number, unit?: string) => `${v > 0 ? "+" : ""}${formatNumber(v, unit)}`;

/** The value a share of the way through sorted ones, between two when it falls between them. */
export function part(sorted: readonly number[], of: number): number {
  const at = (sorted.length - 1) * of;
  const below = sorted[Math.floor(at)]!;
  return tidy(below + (sorted[Math.ceil(at)]! - below) * (at % 1));
}

/** A step people count in, so that edges fall on 10 and not on 9.7. */
export function roundStep(span: number, count: number): number {
  const raw = span / count;
  const size = 10 ** Math.floor(Math.log10(raw));
  return tidy((raw / size > 5 ? 10 : raw / size > 2 ? 5 : raw / size > 1 ? 2 : 1) * size);
}

/** The scale a field is drawn on: round at both ends, and from zero unless that would press the line flat. */
export function room(values: readonly number[]): readonly [low: number, high: number] {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const step = roundStep(high - low || Math.abs(high) || 1, 5);
  const floor = low >= 0 && low <= high - low ? 0 : tidy(Math.floor(tidy(low / step)) * step);
  const top = tidy(Math.ceil(tidy(high / step)) * step);
  return [floor, top > floor ? top : tidy(floor + step)];
}

/** A unit that is a word is said once: "15 to 31 min". A sign or a currency belongs to each figure. */
export const isWord = (unit: string | undefined) => unit !== undefined && unit !== "ratio" && /^[a-z]/i.test(unit) && !/^[A-Z]{3}(\/100)?$/.test(unit);
/** A unit that is a word is said once, after the second figure of two. */
export const beside = (unit: string | undefined) => (isWord(unit) ? undefined : unit);
/** A figure on an axis. The sentence above has said the word, and 1,250,000 is 1.25M: short, and never rounded to 1.3M. `step` is how far one is from the next. */
export function axisNumber(v: number, unit: string | undefined, most: number, step: number): string {
  const each = unit?.endsWith("/100") ? 100 : 1;
  const code = unit?.replace(/\/100$/, "");
  if (Math.abs(most) / each < 10000 || unit === "ratio" || unit === "%") return fine(v, beside(unit), step);
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: Math.min(12, Math.max(3, Math.ceil(Math.log10(most / step)) + 1)), ...(isCurrency(code) ? { style: "currency", currency: code } : {}) } as Intl.NumberFormatOptions).format(v / each).replace("-", "\u2212");
}
export const To = ({ from, to, unit, like = Math.max(Math.abs(from), Math.abs(to)) }: { readonly from: number; readonly to: number; readonly unit: string | undefined; readonly like?: number }) => (
  <>
    <bdi>{fine(from, beside(unit), like)}</bdi> to <bdi>{fine(to, unit, like)}</bdi>
  </>
);

/** A year of days. Of more, the latest are drawn. */
export const MAX_POINTS = 366;
export const middleOf = (i: number, count: number) => (100 * (i + 0.5)) / count;
export const spot = (i: number, count: number, v: number, low: number, high: number) => `${middleOf(i, count).toFixed(3)} ${(100 - 100 * share(v, low, high)).toFixed(3)}`;

/** A line that breaks where a value is missing, and does not pretend to pass through it. */
export const lineOf = (values: readonly (number | undefined)[], low: number, high: number): string =>
  values.map((v, i) => (v === undefined ? "" : `${values[i - 1] === undefined ? "M" : "L"}${spot(i, values.length, v, low, high)}`)).join("");

export interface Mark {
  readonly i: number;
  readonly value: number;
  readonly kind: "now" | "read" | "out" | "alone";
}

/** A value with none beside it has no line to show it, so it is a dot. */
export const alone = (values: readonly (number | undefined)[]): Mark[] => values.flatMap((value, i) => (value !== undefined && values[i - 1] === undefined && values[i + 1] === undefined ? [{ i, value, kind: "alone" as const }] : []));

interface PlotProps {
  readonly idPrefix: string;
  readonly cells: ReturnType<typeof useCells>;
  readonly names: readonly string[];
  readonly said: (i: number) => string;
  readonly low: number;
  readonly high: number;
  readonly unit: string | undefined;
  readonly marks: readonly Mark[];
  readonly children: ReactNode;
}

/** Lines stretch with the box and keep their thickness. The dots and the words over them do not stretch. */
export function Plot({ idPrefix, cells, names, said, low, high, unit, marks, children }: PlotProps) {
  const count = names.length;
  const most = Math.max(Math.abs(low), Math.abs(high));
  // Nothing is the line that matters when some lie below it, so it takes the place of the middle.
  const crosses = low < 0 && high > 0;
  const between = crosses ? 0 : tidy((low + high) / 2);
  const up = share(between, low, high);
  const scale = (v: number) => axisNumber(v, unit, most, Math.min(high - between, between - low));
  return (
    <div className="prg-field-plot">
      <div className="prg-field-scale" aria-hidden="true">
        {[high, between, low].map((v, i) =>
          v === between && (up < 0.12 || up > 0.88) ? null : (
            <bdi key={i} style={vars({ "--prg-y": share(v, low, high) })}>
              {scale(v)}
            </bdi>
          ),
        )}
        {/* As wide as the widest, which hold no room of their own. */}
        <span>{[high, between, low].map(scale).reduce((a, b) => (b.length > a.length ? b : a))}</span>
      </div>
      <div {...cells.group} className="prg-field-box" aria-labelledby={`${idPrefix}-h`}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="prg-field-grid" d={`M0 0H100M0 100H100${crosses ? "" : "M0 50H100"}`} />
          {crosses ? <path className="prg-field-grid" data-zero="" d={`M0 ${100 - 100 * up}H100`} /> : null}
          {children}
        </svg>
        {marks.map((m) => (
          <i key={`${m.kind}${m.kind === "read" ? "" : m.i}`} aria-hidden="true" data-kind={m.kind} style={vars({ "--prg-x": middleOf(m.i, count) / 100, "--prg-y": share(m.value, low, high) })} />
        ))}
        {names.map((name, i) => (
          <button key={i} {...cells.cell(i)} aria-label={`${name}: ${said(i)}`} />
        ))}
      </div>
      <div className="prg-field-ends" aria-hidden="true">
        {[...new Set([0, Math.floor((count - 1) / 2), count - 1])].map((i) => (
          <bdi key={i}>{names[i]}</bdi>
        ))}
      </div>
    </div>
  );
}

/** A slider of the set's own. It follows the hand exactly and rests on whole steps. */
export function Turn({ name, value, min, max, step, said, shown, onChange }: { readonly name: string; readonly value: number; readonly min: number; readonly max: number; readonly step: number; readonly said: string; readonly shown: ReactNode; readonly onChange: (v: number) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const glide = useGlide(input, value, min, max, step);
  // The first position only: after that the thumb belongs to useGlide.
  const [first] = useState({ value, style: vars({ "--prg-fill": `${(100 * (value - min)) / (max - min || 1)}%` }) });
  return (
    <div className="prg-field">
      <div className="prg-field-head">
        <label htmlFor={id}>{name}</label>
        <output htmlFor={id} aria-hidden="true">
          {shown}
        </output>
      </div>
      <input ref={input} id={id} type="range" min={min} max={max} step={step} defaultValue={first.value} style={first.style} aria-valuetext={said} onPointerDown={glide.onPointerDown} onKeyDown={glide.onKeyDown} onChange={(e) => onChange(glide.read(Number(e.target.value)))} />
    </div>
  );
}
