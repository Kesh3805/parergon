import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { answerIn, cameToNothing, keepAsk, resultOf, type Ask, type LoadAnswer, type TalkOptions } from "@parergon/core/ask";
import { ParergonAskAnswer } from "./answer.component.js";

/** What `new Chat({})` of `@ai-sdk/angular` has, as far as this needs it. */
export interface AskChat<M extends { readonly parts: readonly unknown[] } = { readonly parts: readonly unknown[] }> {
  messages: M[];
  readonly status?: string;
}

/**
 * An answer in a chat: finds the rows it stands on, and keeps what it is changed to for the next question. A part that is
 * not an answer draws nothing. `<parergon-ask-part [part]="part" [chat]="chat" />`
 */
@Component({
  selector: "parergon-ask-part",
  imports: [ParergonAskAnswer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[style.display]": "shown() || none() ? 'block' : 'none'" },
  template: `
    @if (shown(); as answer) {
      <parergon-ask-answer [answer]="answer" [data]="rows()" [load]="load()" [options]="options()" (changed)="keep($event)" />
    } @else if (none()) {
      <p class="prg-ask-none" role="status">No answer came of that. Try asking it another way.</p>
    }
  `,
})
export class ParergonAskPart<M extends { readonly parts: readonly unknown[] }> {
  /** A part of a message. */
  readonly part = input.required<unknown>();
  /** The chat it is in. */
  readonly chat = input.required<AskChat<M>>();
  readonly load = input<LoadAnswer>();
  readonly options = input<Omit<TalkOptions, "say" | "tries">>();

  private readonly answer = computed(() => answerIn(this.part()));
  protected readonly shown = computed(() => { const a = this.answer(); return a && !("problems" in a) ? a : undefined; });
  protected readonly none = computed(() => cameToNothing(this.chat().messages, this.part(), this.chat().status));
  protected readonly rows = computed(() => { const a = this.answer(); return a && "source" in a ? resultOf(this.chat().messages, a.source) : undefined; });
  protected keep(ask: Ask) {
    const chat = this.chat();
    chat.messages = keepAsk(chat.messages, this.part(), ask);
  }
}
