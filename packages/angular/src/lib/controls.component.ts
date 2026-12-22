/**
 * The controls. Each writes one value of the answer's local state, and everything bound to that key
 * follows: tables, charts, calculations, other controls. They are native inputs, so the keyboard,
 * forms and screen readers just work, and each sits on the same element React gives it.
 */
import { afterRenderEffect, ChangeDetectionStrategy, Component, computed, Directive, ElementRef, inject, input, signal, viewChild } from "@angular/core";
import type { Frame, FrameNode } from "@parergon/core";
import { formatCell, formatLabel, formatNumber, noRows, rowsOf, STATE_LABEL } from "@parergon/core/catalog";
import { Glide, onGrid, pillSlide, PrgFigure } from "./motion.js";
import { PRG_LOCAL_STATE } from "./state.js";
import { figure, PrgIcon } from "./view.js";

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
export const isPlain = (v: unknown): v is string | number => typeof v === "string" || typeof v === "number";

/** Options are a value, or a value with a name. Anything else is left out, so one bad option never takes the rest with it. */
export function optionsOf(raw: unknown): { readonly value: string | number; readonly label: string }[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((o) => {
    const { value, label } = typeof o === "object" && o !== null ? (o as Record<string, unknown>) : { value: o, label: o };
    return isPlain(value) ? [{ value, label: String(isPlain(label) ? label : value) }] : [];
  });
}

/**
 * Keeps an input showing the state, and puts it back when the state would not take what was entered.
 * It writes only a value that differs, so it never moves the caret, breaks off a composition or
 * clears a number half typed.
 */
@Directive({ selector: "[prgShows]", host: { "(input)": "entered()", "(change)": "entered()" } })
export class PrgShows {
  readonly shows = input.required<string | boolean>({ alias: "prgShows" });
  private readonly turn = signal(0);

  constructor() {
    const el = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
    afterRenderEffect({
      mixedReadWrite: () => {
        this.turn();
        const v = this.shows();
        if (typeof v === "boolean") {
          if (el.checked !== v) el.checked = v;
        } else if (el.value !== v) el.value = v;
      },
    });
  }

  protected entered(): void {
    this.turn.update((n) => n + 1);
  }
}

/** What every control is given, and the one value of local state it keeps. */
@Directive()
abstract class Control<P> {
  readonly node = input.required<FrameNode>();
  readonly frame = input.required<Frame>();
  /** Unique on the page: it ties labels to inputs and one radio to its group. */
  readonly uid = input.required<string>();
  private readonly local = inject(PRG_LOCAL_STATE, { optional: true });
  protected readonly props = computed(() => this.node().props as unknown as P & { readonly label: string; readonly stateKey: string });
  protected readonly raw = computed(() => (this.local?.frameNow?.(this.frame().surfaceId) ?? this.frame()).state[this.props().stateKey]);

  protected set(value: unknown): void {
    this.local?.setState(this.frame().surfaceId, this.props().stateKey, value);
  }
}

@Component({
  selector: "div[prgSelect]",
  imports: [PrgShows],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-field" },
  template: `
    <label [attr.for]="uid() + '-s'">{{ props().label }}</label>
    <select [id]="uid() + '-s'" [prgShows]="index() < 0 ? '' : '' + index()" (change)="choose($event)">
      @if (index() < 0) { <option value="">Choose…</option> }
      @for (o of options(); track $index) { <option [value]="$index">{{ o.label }}</option> }
    </select>
  `,
})
export class PrgSelect extends Control<{ options: unknown }> {
  protected readonly options = computed(() => optionsOf(this.props().options));
  protected readonly index = computed(() => this.options().findIndex((o) => o.value === this.raw()));

  protected choose(e: Event): void {
    const { value } = e.target as HTMLSelectElement;
    const option = value === "" ? undefined : this.options()[Number(value)];
    if (option) this.set(option.value);
  }
}

/** The step to move by: one, unless a usable one is given. */
const stepOf = (step: number | undefined) => (step && step > 0 ? step : 1);

@Component({
  selector: "div[prgSlider]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-field" },
  template: `
    <div class="prg-field-head">
      <label [attr.for]="uid() + '-r'">{{ props().label }}</label>
      <output [attr.for]="uid() + '-r'" aria-hidden="true">{{ said() }}</output>
    </div>
    <input #range [id]="uid() + '-r'" type="range" [attr.min]="props().min" [attr.max]="props().max" [attr.step]="step()" [attr.aria-valuetext]="said()" (pointerdown)="glide.press($event)" (keydown)="glide.key()" (input)="slide($event)" />
  `,
})
export class PrgSlider extends Control<{ min: number; max: number; step?: number; unit?: string }> {
  private readonly range = viewChild.required<ElementRef<HTMLInputElement>>("range");
  protected readonly step = computed(() => stepOf(this.props().step));
  protected readonly value = computed(() => {
    const raw = this.raw();
    return typeof raw === "number" ? raw : this.props().min;
  });
  protected readonly said = computed(() => formatNumber(this.value(), this.props().unit));
  protected readonly glide = new Glide(
    this.range,
    computed(() => ({ value: this.value(), min: this.props().min, max: this.props().max, step: this.step() })),
  );

  protected slide(e: Event): void {
    const next = this.glide.read(Number((e.target as HTMLInputElement).value));
    if (next !== this.raw()) this.set(next);
  }
}

/** Keeps what was typed as text, whatever the kind. There is no password kind: an answer may not ask for one. */
@Component({
  selector: "div[prgTextField]",
  imports: [PrgShows],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-field" },
  template: `
    <label [attr.for]="uid() + '-t'">{{ props().label }}</label>
    @if (props().kind === "multiline") {
      <textarea rows="3" [id]="uid() + '-t'" [attr.placeholder]="props().placeholder" [prgShows]="value()" (input)="type($event)"></textarea>
    } @else {
      <input [attr.type]="props().kind ?? 'text'" [id]="uid() + '-t'" [attr.placeholder]="props().placeholder" [prgShows]="value()" (input)="type($event)" />
    }
  `,
})
export class PrgTextField extends Control<{ kind?: string; placeholder?: string }> {
  protected readonly value = computed(() => {
    const raw = this.raw();
    return typeof raw === "string" ? raw : "";
  });

  protected type(e: Event): void {
    this.set((e.target as HTMLInputElement).value);
  }
}

@Component({
  selector: "div[prgCheckbox]",
  imports: [PrgShows],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-field prg-field-inline" },
  template: `
    <input [id]="uid() + '-c'" type="checkbox" [prgShows]="raw() === true" (change)="set($any($event.target).checked)" />
    <label [attr.for]="uid() + '-c'">{{ props().label }}</label>
  `,
})
export class PrgCheckbox extends Control<object> {}

/** Takes effect at once, where a checkbox waits for a form. */
@Component({
  selector: "div[prgSwitch]",
  imports: [PrgShows],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-field prg-field-inline prg-switch" },
  template: `
    <label [attr.for]="uid() + '-w'">{{ props().label }}</label>
    <input [id]="uid() + '-w'" type="checkbox" role="switch" [prgShows]="raw() === true" (change)="set($any($event.target).checked)" />
  `,
})
export class PrgSwitch extends Control<object> {}

/** A choice of a few, all in view. Native radios, so arrows, forms and screen readers just work. */
@Component({
  selector: "div[prgSegmented]",
  imports: [PrgShows],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-field" },
  template: `
    <span class="prg-field-name" [id]="uid() + '-g'">{{ props().label }}</span>
    <div #list class="prg-segmented" role="radiogroup" [attr.aria-labelledby]="uid() + '-g'">
      @for (o of options(); track $index) {
        <label><input type="radio" [attr.name]="uid() + '-g'" [prgShows]="o.value === raw()" (change)="set(o.value)" /><span>{{ o.label }}</span></label>
      }
    </div>
  `,
})
export class PrgSegmented extends Control<{ options: unknown }> {
  private readonly list = viewChild<ElementRef<HTMLElement>>("list");
  protected readonly options = computed(() => optionsOf(this.props().options));

  constructor() {
    super();
    pillSlide(
      this.list,
      computed(() => this.options().findIndex((o) => o.value === this.raw())),
    );
  }
}

/** A small count, one step at a time. */
@Component({
  selector: "div[prgStepper]",
  imports: [PrgFigure, PrgIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-field", role: "group", "[attr.aria-labelledby]": "uid() + '-n'" },
  template: `
    @let f = shown();
    <span class="prg-field-name" [id]="uid() + '-n'">{{ props().label }}</span>
    <div class="prg-stepper">
      <button type="button" [attr.aria-label]="'Decrease ' + props().label" [attr.aria-disabled]="down().end || null" (click)="move(down())"><svg prgIcon="flat"></svg></button>
      <output><span [prgFigure]="f.value" [text]="f.number"></span>@if (f.unit) {<span class="prg-figure-unit"> {{ f.unit }}</span>}</output>
      <button type="button" [attr.aria-label]="'Increase ' + props().label" [attr.aria-disabled]="up().end || null" (click)="move(up())"><svg prgIcon="plus"></svg></button>
    </div>
  `,
})
export class PrgStepper extends Control<{ min: number; max: number; step?: number; unit?: string }> {
  protected readonly value = computed(() => {
    const raw = this.raw();
    return isNumber(raw) ? raw : this.props().min;
  });
  protected readonly shown = computed(() => figure(this.value(), this.props().unit));
  protected readonly down = computed(() => this.next(-1));
  protected readonly up = computed(() => this.next(1));

  private next(sign: 1 | -1) {
    const { min, max } = this.props();
    const value = this.value();
    const step = stepOf(this.props().step);
    const to = onGrid(value + sign * step, min, step);
    // A value that starts outside the range comes back to its edge.
    const next = value < min || value > max ? Math.min(Math.max(to, min), max) : to;
    return { next, end: next < min || next > max || (next - value) * sign <= 0 };
  }

  protected move({ next, end }: { readonly next: number; readonly end: boolean }): void {
    if (!end) this.set(next);
  }
}

/** Options from host data, each with its own words and figure, to pick one of. */
@Component({
  selector: "fieldset[prgChoices]",
  imports: [PrgFigure, PrgShows],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-choices" },
  template: `
    <legend>{{ props().label }}</legend>
    @if (!rows().length) { <p class="prg-value-state">{{ none() }}</p> }
    <div class="prg-choice-list">
      @for (r of rows(); track $index) {
        <label class="prg-choice">
          <input type="radio" [attr.name]="uid() + '-o'" [prgShows]="r.value === raw()" (change)="set(r.value)" />
          <span class="prg-choice-name">{{ r.name }}</span>
          @if (props().amountKey) {
            <span class="prg-choice-amount">@if (r.amount; as a) {<span [prgFigure]="a.value" [text]="a.number"></span>@if (a.unit) {<span class="prg-figure-unit"> {{ a.unit }}</span>}@if (props().amountLabel) {<small> {{ props().amountLabel }}</small>}} @else {<span class="prg-value-state">{{ noValue }}</span>}</span>
          }
          @if (r.detail !== undefined) { <span class="prg-choice-detail">{{ r.detail }}</span> }
        </label>
      }
    </div>
  `,
})
export class PrgChoices extends Control<{ options: unknown; valueKey: string; labelKey?: string; detailKey?: string; amountKey?: string; unit?: string; amountLabel?: string }> {
  protected readonly noValue = STATE_LABEL.null;
  protected readonly none = computed(() => noRows(this.node(), "/options", "No options"));
  protected readonly rows = computed(() => {
    const p = this.props();
    return rowsOf(p.options)
      .filter((row) => isPlain(row[p.valueKey]))
      .map((row) => {
        const amount = p.amountKey ? row[p.amountKey] : undefined;
        const detail = p.detailKey ? row[p.detailKey] : undefined;
        return {
          value: row[p.valueKey],
          name: formatLabel(row[p.labelKey ?? p.valueKey]),
          amount: isNumber(amount) ? figure(amount, p.unit) : undefined,
          detail: detail == null ? undefined : formatCell(detail),
        };
      });
  });
}
