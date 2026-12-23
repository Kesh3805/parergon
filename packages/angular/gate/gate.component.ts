import { afterRenderEffect, ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, linkedSignal, signal, untracked, viewChild } from "@angular/core";
import { PrgIcon, type Catalog, type PrgPart } from "@parergon/angular";
import { STATE_LABEL, stateOf } from "@parergon/core/catalog";
import { changeWords, GATE_FALLBACK, GATE_MARK, GATE_NONE, GATE_PART, gateDefinition, gateFace, gateWords, leftWords, minutesLeft, planNews, type Gate, type GateState, type PlanChange } from "@parergon/core/gate";
import { PrgGates, type FoundGate } from "./gates.js";

let cards = 0;

/** One change: what it was, struck through, and what it will be. */
@Component({
  selector: "div[prgGateChange]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let w = words();
    <dt><bdi>{{ of().field }}</bdi>@if (fresh()) {<span class="prg-g-new">Different</span>}</dt>
    <dd>
      @if (w.same) {<span><bdi>{{ w.will }}, unchanged</bdi></span>} @else {
        @if (w.was !== undefined) {<del><span class="prg-sr">Before: </span><bdi>{{ w.was }}</bdi></del>}
        @if (w.will !== undefined) {<ins><span class="prg-sr">After: </span><bdi>{{ w.will }}</bdi></ins>}
        @if (w.note) {<small>{{ w.note }}</small>}
      }
    </dd>
  `,
})
export class PrgGateChange {
  readonly of = input.required<PlanChange>({ alias: "prgGateChange" });
  readonly fresh = input(false);
  protected readonly words = computed(() => changeWords(this.of()));
}

/** One gate, drawn. Put it inside an answer, or in an element with `prgScope`. */
@Component({
  selector: "prg-gate-card",
  imports: [PrgGateChange, PrgIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `
    @let s = state();
    @let f = face();
    @let w = words();
    <section #box tabindex="-1" class="prg-x prg-o prg-gate" [attr.data-status]="s.status" [attr.aria-labelledby]="uid">
      <header class="prg-o-head">
        <div>
          <h3 [id]="uid"><bdi>{{ s.plan?.title ?? label() }}</bdi></h3>
          @if (s.plan?.target) {<p class="prg-o-quiet"><bdi>{{ s.plan!.target }}</bdi></p>}
        </div>
        @if (f.pill; as p) {<span class="prg-o-pill" [attr.data-tone]="p[1] ?? null"><bdi>{{ p[0] }}</bdi></span>}
      </header>
      <div class="prg-g-said" role="status" [attr.data-tone]="w.tone ?? null">
        @if (w.tone) {<svg [prgIcon]="mark[w.tone]"></svg>}
        <span><bdi>{{ w.say }}</bdi></span>
      </div>
      @for (plan of s.plan ? [s.plan] : []; track plan.id) {
        <div class="prg-g-plan" [attr.data-over]="f.over || null">
          @if (plan.changes.length) {
            <div class="prg-g-part">
              <h4>{{ f.heading }}</h4>
              <dl class="prg-a-diff">
                @for (c of plan.changes; track $index) {<div [prgGateChange]="c" [fresh]="news()?.rows?.has(c) ?? false"></div>}
              </dl>
            </div>
          }
          @if (plan.effects?.length) {
            <div class="prg-a-lines">
              <h4>{{ plan.changes.length ? "What else it does" : "What it does" }}</h4>
              <ul>@for (line of plan.effects; track $index) {<li><bdi>{{ line }}</bdi></li>}</ul>
            </div>
          }
          @if (s.status === "ready" || s.status === "executing" || s.status === "unknown") {
            @if (plan.undo === false) {
              <div class="prg-o-alert"><svg prgIcon="warning"></svg><span><bdi>This cannot be undone.</bdi></span></div>
            } @else {
              <p class="prg-o-quiet"><bdi>{{ plan.undo ? "This can be undone." : "It does not say whether this can be undone." }}</bdi></p>
            }
          }
          @if (left(); as text) {<p class="prg-o-quiet"><bdi>{{ text }}</bdi></p>}
        </div>
      }
      @if (s.status !== "done" || onNext()) {
        <div class="prg-o-foot prg-a-answers">
          <!-- Each in a block of its own, so that a button with the keyboard on it never turns into another. -->
          @if (s.status === "ready" || s.status === "executing") {
            <button type="button" class="prg-button" data-variant="primary" [attr.aria-disabled]="f.off || null" (click)="gate().approve(s.plan!.id)">Approve</button>
            <button type="button" class="prg-button" data-variant="secondary" [attr.aria-disabled]="s.status !== 'ready' || null" (click)="gate().decline()">Decline</button>
          } @else if (s.status === "unknown") {
            <button type="button" class="prg-button" data-variant="primary" (click)="gate().retry()">Send it again</button>
          } @else if (f.ask) {
            <button type="button" class="prg-button" [attr.data-variant]="s.status === 'declined' ? 'secondary' : 'primary'" [attr.aria-disabled]="s.status === 'preparing' || null" (click)="gate().prepare()">{{ f.ask }}</button>
          }
          @if (onNext(); as next) {<button type="button" class="prg-button" data-variant="secondary" (click)="next()">Go on to the next one</button>}
        </div>
      }
    </section>
  `,
})
export class PrgGateCard {
  readonly gate = input.required<Gate>();
  readonly label = input.required<string>();
  /** What a plan rests on, as things are now. */
  readonly fingerprint = input<string>();
  /** It was about something else a moment ago. */
  readonly moved = input(false);
  /** Leads on to what the card points at by now, once this has ended. Without it, there is no button for that. */
  readonly onNext = input<() => void>();

  protected readonly uid = `prg-gate-${++cards}`;
  protected readonly mark = GATE_MARK;
  private readonly box = viewChild.required<ElementRef<HTMLElement>>("box");
  private readonly beat = signal(0);
  protected readonly state = computed<GateState>(() => {
    this.beat();
    return this.gate().getState();
  });
  /** Looked at once a second, and drawn again once a minute. */
  private readonly minutes = linkedSignal(() => minutesLeft(this.state(), Date.now()));
  protected readonly left = computed(() => leftWords(this.minutes()));
  protected readonly news = computed(() => {
    const { status, plan, previous } = this.state();
    return status === "ready" && plan && previous ? planNews(plan, previous) : undefined;
  });
  protected readonly words = computed(() => gateWords(this.state(), this.minutes() === 0, this.moved(), this.news()));
  protected readonly face = computed(() => gateFace(this.state()));

  constructor() {
    effect((cleanup) => cleanup(this.gate().subscribe(() => this.beat.update((n) => n + 1))));
    effect(() => {
      const now = this.fingerprint();
      if (now !== undefined) this.gate().inputs(now);
    });
    const running = computed(() => this.state().status === "ready" && this.state().deadline !== undefined);
    effect((cleanup) => {
      if (!running()) return;
      const timer = setInterval(() => this.minutes.set(minutesLeft(untracked(this.state), Date.now())), 1_000);
      cleanup(() => clearInterval(timer));
    });
    // The button that had the keyboard may be about to go. Focus moves to the card and not to the next button,
    // so that a key held or pressed twice cannot answer what was not read. An effect runs before its component
    // is drawn again, and the other after, so between them they see the button go.
    let had = false;
    const holds = () => this.box().nativeElement.contains(document.activeElement);
    const drawn = () => [this.state(), this.onNext()] as const;
    effect(() => {
      drawn();
      had = typeof document !== "undefined" && untracked(holds);
    });
    afterRenderEffect({
      write: () => {
        drawn();
        if (had && !untracked(holds)) untracked(this.box).nativeElement.focus({ preventScroll: true });
        had = false;
      },
      // Once it is on the page, and not when it is on its way there.
      read: () => {
        const { status, plan } = this.state();
        const gate = this.gate();
        if (status === "ready") untracked(() => gate.shown(plan!.id));
      },
    });
  }
}

/** Shows a registered action on an input, from the plan to how it ended. For use in your own page; an answer uses `gateCatalog`. */
@Component({
  selector: "prg-gated-action",
  imports: [PrgGateCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `
    @if (now(); as n) {
      <prg-gate-card [gate]="n.gate" [label]="n.action.label" [fingerprint]="fingerprint()" [moved]="held().moved" [onNext]="next()" />
    } @else {
      <section class="prg-x prg-o"><p class="prg-value-state">{{ none }}</p></section>
    }
  `,
})
export class PrgGatedAction {
  /** The name of a registered action. */
  readonly action = input.required<string>();
  readonly input = input.required<unknown>();
  /** Cards for one action on one input in one scope are the same request. In an answer it is the message. */
  readonly scope = input("");

  protected readonly none = GATE_NONE;
  private readonly gates = inject(PrgGates, { optional: true });
  private readonly beat = signal(0);
  private readonly wanted = computed(() => this.gates?.find(this.action(), this.input(), this.scope()));
  /** An approval that was sent stays in view until its reader has seen how it ended, whatever the card points at by then. */
  protected readonly held = linkedSignal<{ readonly wanted: FoundGate | undefined; readonly beat: number }, { readonly found: FoundGate | undefined; readonly moved: boolean }>({
    source: () => ({ wanted: this.wanted(), beat: this.beat() }),
    computation: ({ wanted }, was) => {
      const old = was?.value.found;
      if (!was || old?.id === wanted?.id) return { found: wanted, moved: was?.value.moved ?? false };
      const state = old?.gate.getState();
      if (state?.attempt !== undefined && (state.status === "executing" || state.status === "unknown" || state.status === "done" || state.status === "failed")) return was.value;
      // What was being read is gone, and the reader is told so.
      return { found: wanted, moved: state !== undefined && state.status !== "idle" };
    },
  });
  protected readonly now = computed(() => this.held().found);
  private readonly other = computed(() => this.now()?.id !== this.wanted()?.id);
  protected readonly fingerprint = computed(() => (this.other() ? undefined : this.now()?.action.fingerprint?.(this.input())));
  private readonly onward = () => this.held.set({ found: this.wanted(), moved: false });
  protected readonly next = computed(() => {
    this.beat();
    const status = this.now()?.gate.getState().status;
    return this.other() && this.wanted() && (status === "done" || status === "failed") ? this.onward : undefined;
  });

  constructor() {
    effect((cleanup) => {
      const gate = this.now()?.gate;
      if (gate) cleanup(gate.subscribe(() => this.beat.update((n) => n + 1)));
    });
  }
}

@Component({
  selector: "prg-gate-in-answer",
  imports: [PrgGatedAction],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `
    @if (missing(); as why) {
      <section class="prg-x prg-o"><p class="prg-value-state">{{ why }}</p></section>
    } @else {
      <prg-gated-action [action]="part().props.action" [input]="part().props.input" [scope]="scope()" />
    }
  `,
})
class PrgGateInAnswer {
  readonly part = input.required<PrgPart<{ readonly action: string; readonly input?: unknown }>>();
  protected readonly missing = computed(() => {
    const { node } = this.part();
    const state = stateOf(node, "/input");
    if (state !== "present") return STATE_LABEL[state];
    return node.bindings.some((b) => b.propPointer.startsWith("/input") && (b.withheld?.length ?? 0) > 0) ? GATE_PART : undefined;
  });
  // The key is message/surface/node/type: everything before the last three is the message.
  protected readonly scope = computed(() => this.part().node.stateKey.split("/").slice(0, -3).join("/"));
}

/**
 * The component an answer uses, for the actions you registered: `{ ...defaultCatalog, ...gateCatalog(actions) }`.
 * Make it once, outside your components. A name that is not among them is refused as the answer is checked.
 */
export function gateCatalog(actions: { readonly [name: string]: { readonly label: string } }): Catalog {
  return Object.freeze({ GatedAction: { definition: gateDefinition(actions), component: PrgGateInAnswer, fallbackText: () => GATE_FALLBACK } });
}
