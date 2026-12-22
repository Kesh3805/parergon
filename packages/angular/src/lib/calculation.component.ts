import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { calculate, type CalcOp, type FrameNode } from "@parergon/core";
import { formatNumber, STATE_LABEL, stateOf } from "@parergon/core/catalog";
import { PrgFigure } from "./motion.js";
import { figure } from "./view.js";

/** What stands between two terms: a sign to see, and the words to hear. */
const BETWEEN: Record<CalcOp, readonly [sign: string, word: string]> = {
  add: ["+", "plus"],
  subtract: ["\u2212", "minus"],
  multiply: ["\u00d7", "times"],
  divide: ["\u00f7", "divided by"],
  min: [",", "and"],
  max: [",", "and"],
};
const OF: Partial<Record<CalcOp, string>> = { min: "The least of", max: "The most of" };

interface Term {
  readonly label: string;
  readonly value?: unknown;
  readonly unit?: string;
}

/** A term as it is read: a figure in its unit, a switch as on or off, a dash for what is not there. */
const said = (v: unknown, unit: string | undefined) => (typeof v === "number" && Number.isFinite(v) ? formatNumber(v, unit) : typeof v === "boolean" ? (v ? "on" : "off") : "\u2014");

/** The figure and its working, or the term that stopped it and why, in plain words. */
export function calculation(node: FrameNode) {
  const p = node.props as { label: string; how: CalcOp; terms?: readonly Term[]; unit?: string; note?: string };
  const terms = Array.isArray(p.terms) ? p.terms : [];
  const worked = calculate(p.how, terms.map((t) => t?.value));
  const [sign, word] = BETWEEN[p.how] ?? ["", ""];
  let result: { readonly value: number; readonly number: string; readonly unit?: string; readonly text: string } | undefined;
  let why = "";
  if (worked.ok) {
    result = { ...figure(worked.value, p.unit), text: formatNumber(worked.value, p.unit) };
  } else {
    const t = terms[worked.term];
    const name = t?.label ?? "A term";
    if (worked.reason === "missing") {
      const state = stateOf(node, `/terms/${worked.term}/value`);
      why = `${name}: ${(state === "present" || state === "missing" ? STATE_LABEL.missing : STATE_LABEL[state]).toLowerCase()}`;
    } else if (worked.reason === "not-a-number") why = `${name} is not a number`;
    else if (worked.reason === "zero") why = `${name} is zero, so this cannot be divided`;
    else why = "Too large to show";
  }
  // A control's figure is the plan's own until the reader sets it, and is never the app's.
  const from = (as: "suggested" | "chosen") => terms.filter((_, i) => node.given?.[i] === as).map((t) => t.label).join(", ");
  const [suggested, chosen] = [from("suggested"), from("chosen")];
  const given = suggested ? `Rests on suggested values: ${suggested}` : chosen && `Rests on values you set: ${chosen}`;
  return {
    label: p.label,
    given,
    of: OF[p.how],
    sign,
    word,
    // Added, taken or compared, terms are in the result's unit unless they say otherwise; multiplied, they need not be.
    terms: terms.map((t) => ({ label: t?.label ?? "", text: said(t?.value, t?.unit ?? (p.how === "multiply" || p.how === "divide" ? undefined : p.unit)) })),
    result,
    why,
    note: p.note,
    status: result ? `${p.label}: ${result.text}${suggested && `. ${given}`}` : `${p.label}: ${why}`,
  };
}

/**
 * A figure worked out in the open from the host's data and the reader's controls. The result is large,
 * the working is always in view beneath it, and a figure that cannot be worked out says which term
 * stopped it. The result is said once more, politely, to whoever listens.
 */
@Component({
  selector: "prg-calculation",
  imports: [PrgFigure],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `
    @let c = view();
    <section class="prg-x prg-calculation" [attr.aria-labelledby]="uid() + '-h'">
      <div class="prg-x-head"><h3 class="prg-section-title" [id]="uid() + '-h'">{{ c.label }}</h3></div>
      @if (c.result; as r) {
        <p class="prg-calculation-said">
          <strong><span [prgFigure]="r.value" [text]="r.number"></span>@if (r.unit) {<span class="prg-figure-unit"> {{ r.unit }}</span>}</strong>
        </p>
      } @else {
        <p class="prg-value-state">{{ c.why }}</p>
      }
      <p class="prg-calculation-from">
        @if (c.of) {<span class="prg-calculation-of">{{ c.of }} </span>}
        @for (t of c.terms; track $index; let i = $index) {
          @if (i > 0) {<i><span aria-hidden="true">{{ c.sign }}</span><span class="prg-sr"> {{ c.word }} </span></i>}
          <span>{{ t.label }} <b><bdi>{{ t.text }}</bdi></b></span>
        }
        @if (c.result; as r) {<i><span aria-hidden="true">=</span><span class="prg-sr"> equals </span></i><span><b><bdi>{{ r.text }}</bdi></b></span>}
      </p>
      @if (c.given) { <p class="prg-calculation-given">{{ c.given }}</p> }
      @if (c.note) { <p class="prg-x-note">{{ c.note }}</p> }
      <p class="prg-sr" role="status" aria-live="polite">{{ c.status }}</p>
    </section>
  `,
})
export class PrgCalculation {
  readonly node = input.required<FrameNode>();
  readonly uid = input.required<string>();
  protected readonly view = computed(() => calculation(this.node()));
}
