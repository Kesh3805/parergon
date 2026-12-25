import { NgTemplateOutlet } from "@angular/common";
import { afterNextRender, ChangeDetectionStrategy, Component, computed, effect, forwardRef, inject, input, signal, untracked } from "@angular/core";
import { ParergonMessage, PrgScope } from "@parergon/angular";
import { endWords, lineageLine, pinKey, placeWords, runLine, splitProse, STEP_WORD, stepNote, titleOf, type Artifact, type RunState, type RunStore } from "@parergon/core/runs";
import type { MotionEvent } from "@parergon/core/experience";
import { PRG_LIVE_RUN, PrgMoved } from "./moved.directive.js";
import { PRG_WORKSPACE } from "./workspace.js";

const SETTLED: { readonly [status: string]: MotionEvent | undefined } = { done: "tool.complete", failed: "tool.complete", recovered: "tool.recover" };

/** What was done: a list while it runs, and one line, with the list behind it, when it is over. */
@Component({
  selector: "prg-run-steps",
  imports: [NgTemplateOutlet, PrgMoved],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `
    <ng-template #list>
      <ol class="prg-run-steps">
        @for (step of steps(); track step.id) {
          <li class="prg-run-step" [attr.data-status]="step.status" [prgMoved]="'tool.start'" [thing]="'step:' + step.id" [at]="'start'">
            <span class="prg-run-mark" aria-hidden="true" [prgMoved]="settled[step.status]" [thing]="'mark:' + step.id" [at]="step.status"></span>
            <span class="prg-run-label">{{ step.label }}</span>
            <small><span class="prg-sr">{{ word[step.status] + ". " }}</span>{{ note(step) }}</small>
          </li>
        }
      </ol>
    </ng-template>
    @if (steps().length) {
      @if (run().status === "live") {
        <div class="prg-run-work" role="status" aria-live="polite" aria-label="Working"><ng-container [ngTemplateOutlet]="list" /></div>
      } @else {
        @let sum = line();
        <details class="prg-run-sum">
          <summary>
            <span class="prg-run-line"><span>{{ sum.line }}</span>@if (sum.recovered) {<span class="prg-run-note">{{ sum.recovered }}</span>}@if (sum.failed) {<span class="prg-run-note" data-tone="bad">{{ sum.failed }}</span>}</span>
          </summary>
          <ng-container [ngTemplateOutlet]="list" />
          @if (sum.from) { <p class="prg-run-from">{{ sum.from }}</p> }
        </details>
      }
    }
  `,
})
export class PrgRunSteps {
  readonly run = input.required<RunState>();
  protected readonly settled = SETTLED;
  protected readonly word = STEP_WORD;
  protected readonly note = stepNote;
  protected readonly steps = computed(() => this.run().stepOrder.map((id) => this.run().steps[id]!));
  protected readonly line = computed(() => runLine(this.run()));
}

/** Pin and Open, on an artifact that has arrived, inside a workspace. */
@Component({
  selector: "prg-place-acts",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `
    @if (ws) {
      @let p = pin();
      @let name = title();
      <div class="prg-place-acts">
        <button type="button" [attr.aria-pressed]="!!p" [attr.aria-label]="p ? (behind() ? 'Update the pinned ' + name : 'Unpin ' + name) : 'Pin ' + name" (click)="toggle()">{{ p ? (behind() ? "Update pin" : "Pinned") : "Pin" }}</button>
        <button #open type="button" [attr.aria-label]="'Open ' + name" [attr.aria-expanded]="ws.open() === key()" (click)="ws.show(key(), open)">Open</button>
      </div>
    }
  `,
})
export class PrgPlaceActions {
  readonly runId = input.required<string>();
  readonly artifact = input.required<Artifact>();
  protected readonly ws = inject(PRG_WORKSPACE, { optional: true });
  protected readonly key = computed(() => pinKey(this.runId(), this.artifact().id));
  protected readonly title = computed(() => titleOf(this.artifact()));
  protected readonly pin = computed(() => this.ws?.dock().pins.find((p) => p.key === this.key()));
  protected readonly behind = computed(() => (this.pin()?.revision ?? Infinity) < (this.artifact().revision ?? 0));

  protected toggle(): void {
    if (this.pin() && !this.behind()) this.ws!.unpin(this.key());
    else this.ws!.pin(this.runId(), this.artifact());
  }
}

/** One artifact in its place: held at its size, then drawn there, or a line that says it will not come. */
@Component({
  selector: "prg-run-place",
  imports: [ParergonMessage, PrgMoved, PrgPlaceActions],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `
    @let a = artifact();
    @if (a.state === "reserved") {
      <div class="prg-run-place" data-state="reserved" [style.min-height.px]="a.layout?.minHeight" [style.aspect-ratio]="a.layout?.aspectRatio" aria-busy="true"><span class="prg-run-wait">{{ words() }}</span></div>
    } @else if (a.state !== "hydrated") {
      <div class="prg-run-place" [attr.data-state]="a.state" role="note">{{ words() }}</div>
    } @else {
      <figure class="prg-run-place" data-state="hydrated" [prgMoved]="'artifact.hydrate'" [thing]="'artifact:' + a.id" [at]="'hydrated:' + (a.revision ?? 0)" [style.min-height.px]="a.layout?.minHeight">
        @for (m of [message()]; track artifact().revision) { <parergon-message [message]="m" [data]="a.data" mode="planned" /> }
        @if (a.lineage || ws) {
          <figcaption class="prg-run-lineage">
            @if (a.lineage; as l) { <span class="prg-run-source">{{ source(l) }}</span> }
            @if (ws) { <prg-place-acts [runId]="run().runId" [artifact]="a" /> }
            @if (a.lineage?.query; as query) {
              <details>
                <summary>Query</summary>
                <pre><code>{{ query }}</code></pre>
              </details>
            }
          </figcaption>
        }
      </figure>
    }
  `,
})
export class PrgRunPlace {
  readonly artifact = input.required<Artifact>();
  readonly run = input.required<RunState>();
  readonly history = input(false);
  protected readonly ws = inject(PRG_WORKSPACE, { optional: true });
  protected readonly source = lineageLine;
  protected readonly words = computed(() => placeWords(this.artifact()));
  protected readonly message = computed(() => {
    const { id, surface } = this.artifact();
    return { id: `${this.run().runId}-${id}`, status: "complete", parts: surface ? [{ type: "surface", id: surface.id, surface }] : [] };
  });

  constructor() {
    const runId = computed(() => this.run().runId);
    effect((cleanup) => {
      const [id, artifact, history] = [runId(), this.artifact(), this.history()];
      const gone = untracked(() => this.ws?.see(id, artifact, history));
      if (gone) cleanup(gone);
    });
  }
}

type Block = { readonly key: string; readonly message: object } | { readonly key: string; readonly artifact: Artifact };

/**
 * One answer: the work while it runs, the prose with each artifact in its place, and artifacts the
 * prose does not place after it, in the order they were first heard of. What every message shares
 * comes from `provideParergon`.
 */
@Component({
  selector: "parergon-run",
  imports: [ParergonMessage, PrgRunPlace, PrgRunSteps],
  hostDirectives: [PrgScope],
  providers: [{ provide: PRG_LIVE_RUN, useExisting: forwardRef(() => ParergonRun) }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-run", "[attr.data-status]": "now()?.status ?? null", "[attr.data-history]": "history() || null" },
  template: `
    @if (now(); as r) {
      <prg-run-steps [run]="r" />
      @for (b of blocks(); track b.key) {
        @if ("message" in b) {
          <parergon-message [message]="b.message" mode="markdown" />
        } @else {
          <prg-run-place [artifact]="b.artifact" [run]="r" [history]="history()" />
        }
      }
      @if (ended(); as words) { <p class="prg-run-ended" role="note">{{ words }}</p> }
    } @else if (text()) {
      <parergon-message [message]="text()" mode="markdown" />
    }
  `,
})
export class ParergonRun {
  /** The run as it is now. Not needed with `store`. */
  readonly run = input<RunState>();
  /** A store that a stream feeds (`createRunStore`): the run is followed as it goes. */
  readonly store = input<RunStore>();
  /** The answer's prose, with `[[artifact:<id>]]` where each artifact belongs. */
  readonly text = input("");
  /** While true, a half-written anchor at the end is held back. Default: the run is live. */
  readonly streaming = input<boolean>();
  /** True for a run restored from a snapshot: what is pinned from it is history, not current. */
  readonly history = input(false);

  private drawn = false;
  /** What is there when the run first appears has already happened. */
  get watched(): boolean {
    return this.drawn && !this.history();
  }

  private readonly beat = signal(0);
  protected readonly now = computed(() => {
    this.beat();
    return this.store() ? this.store()!.getState() : this.run();
  });
  private readonly live = computed(() => this.streaming() ?? this.now()?.status === "live");
  private readonly segments = computed(() => splitProse(this.text(), this.live()));
  protected readonly ended = computed(() => (this.now() ? endWords(this.now()!) : undefined));
  protected readonly blocks = computed((): readonly Block[] => {
    const run = this.now();
    if (!run) return [];
    const segments = this.segments();
    const placed = new Set<string>();
    const blocks = segments.flatMap((s, i): Block[] => {
      if ("text" in s) {
        const status = this.live() && i === segments.length - 1 ? "streaming" : "complete";
        return s.text.trim() ? [{ key: `text ${i}`, message: { id: `${run.runId}-t${i}`, status, parts: [{ type: "text", id: "t", text: s.text }] } }] : [];
      }
      // An anchor to nothing the run knows is left out, not shown as brackets. One place for each artifact.
      const artifact = run.artifacts[s.artifactId];
      if (!artifact || placed.has(s.artifactId)) return [];
      placed.add(s.artifactId);
      return [{ key: s.artifactId, artifact }];
    });
    return [...blocks, ...run.order.filter((id) => !placed.has(id)).map((id) => ({ key: id, artifact: run.artifacts[id]! }))];
  });

  constructor() {
    // Once its first drawing, and all that this asked for, is over.
    afterNextRender({ read: () => void (this.drawn = true) });
    effect((cleanup) => {
      const store = this.store();
      if (!store) return;
      const read = () => this.beat.update((n) => n + 1);
      untracked(read);
      cleanup(store.subscribe(read));
    });
  }
}
