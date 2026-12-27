import { afterRenderEffect, booleanAttribute, ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, output, signal } from "@angular/core";
import { defaultCatalog, ParergonMessage, PRG_CONFIG } from "@parergon/angular";
import { businessCatalog } from "@parergon/angular/packs";
import { inBubble, inspectResult } from "@parergon/cards/packs";
import type { Fixes, Problem } from "@parergon/core";

/** By what it says: a chat makes its messages anew with each word that arrives. */
const equal = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** What is inside the element stands there when the result is words, an error or empty: `<parergon-tool-answer [result]="part.output">Done</parergon-tool-answer>` */
@Component({
  selector: "parergon-tool-answer",
  imports: [ParergonMessage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[class.prg-tool-answer]": "seen().draws.length > 0", "[style.display]": "seen().draws.length ? null : 'contents'" },
  template: `
    @if (seen().error; as error) { <parergon-message [message]="$any(error.message)" /> }
    @if (seen().card; as card) {
      <parergon-message [message]="card.message" [data]="card.data" [catalog]="catalog()" />
      <details class="prg-tool-all" (toggle)="open.set($any($event.currentTarget).open)">
        <summary>All fields</summary>
        @if (open()) { <parergon-message message="" [data]="seen().data" [descriptors]="seen().descriptors" /> }
      </details>
    } @else if (seen().descriptors.length) {
      <parergon-message message="" [data]="seen().data" [descriptors]="seen().descriptors" />
    } @else if (!seen().error) {
      <ng-content />
    }
  `,
})
export class ParergonToolAnswer {
  /** What the tool gave back: JSON, JSON as text, or a result of the Model Context Protocol. */
  readonly result = input.required<unknown>();
  /** What whole amounts of money are in, for all of the result. Say it for any tool that returns money: 2500 beside "USD" is $2,500 in one service and $25.00 in the next. */
  readonly amounts = input<"whole" | "cents">();
  /** Corrections, as `readResult` takes them: `{ "/total": { unit: "USD/100" } }` for an amount in cents. */
  readonly fixes = input<Fixes>({});
  /** With false, a result never becomes a finished card, such as a receipt. */
  readonly cards = input(true);
  /** Without cards of its own, for an answer in a chat bubble. Left out, it looks whether it is in one. A finished card, such as a receipt, keeps its frame. */
  readonly flat = input<boolean | undefined, unknown>(undefined, { transform: (v) => (v === undefined ? undefined : booleanAttribute(v)) });
  /** Told of everything worth looking at. `inspectResult(result).problems` is the same list. */
  readonly problem = output<Problem>();

  private readonly config = inject(PRG_CONFIG, { optional: true });
  protected readonly open = signal(false);
  /** The app's own components come first, so a card it has restyled stays restyled. */
  protected readonly catalog = computed(() => ({ ...businessCatalog, ...(this.config?.().catalog ?? defaultCatalog) }));
  private readonly given = computed(() => ({ result: this.result(), amounts: this.amounts(), fixes: this.fixes(), cards: this.cards() }), { equal });
  protected readonly seen = computed(() => inspectResult(this.given().result, this.given()));

  constructor() {
    const box = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterRenderEffect(() => { box.toggleAttribute("data-flat", !this.seen().card && this.seen().draws.length > 0 && (this.flat() ?? inBubble(box))); });
    effect(() => { for (const p of this.seen().problems) this.problem.emit(p); });
  }
}
