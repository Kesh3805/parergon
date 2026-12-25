import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, linkedSignal, output, untracked } from "@angular/core";
import { ParergonMessage, PrgScope } from "@parergon/angular";
import { keyOf, openAnswer, type Ask, type DeskAnswer, type OpenAnswer, type Part, type Step, type TalkOptions, type Turn } from "@parergon/core/ask";

/** `<parergon-ask-answer [answer]="part.output" [data]="resultOf(messages, part.output.source)" />` */
@Component({
  selector: "parergon-ask-answer",
  imports: [ParergonMessage],
  hostDirectives: [PrgScope],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-ask", style: "display: block", tabindex: "-1", role: "group", "[attr.aria-label]": "at()?.turn?.question || 'Answer'" },
  template: `
    @if (at(); as now) {
      @if (now.turn.ok && now.turn.parts.length) {
        <div class="prg-ask-parts" role="group" aria-label="How it was read">
          @for (p of now.turn.parts; track $index + " " + p.text) {
            <button type="button" class="prg-ask-part" [attr.aria-label]="'Take away: ' + p.text" (click)="go(p)">{{ p.text }}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg></button>
          }
        </div>
      }
      <parergon-message [message]="message()" mode="planned" />
      @if (now.turn.ok && (now.turn.next.length || now.back)) {
        <div class="prg-ask-next" role="group" aria-label="Go on">
          @if (now.back; as back) {
            <button type="button" class="prg-ask-back" (click)="show(back)"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 2.5L4 6l3.5 3.5" /></svg>Back</button>
          }
          @for (s of now.turn.next; track s.text) {
            <button type="button" class="prg-ask-step" (click)="go(s)">{{ s.text }}</button>
          }
        </div>
      }
      <p class="prg-sr" role="status">{{ now.back ? words() : "" }}</p>
    }
  `,
})
export class ParergonAskAnswer {
  /** What the desk's tool gave back, or a turn of a talk. */
  readonly answer = input.required<DeskAnswer | Turn>();
  /** The tool result it was worked out from: `resultOf(messages, answer.source)`. */
  readonly data = input<unknown>();
  /** As the desk was given them. */
  readonly options = input<Omit<TalkOptions, "say" | "tries">>();
  /** The ask that is shown now, so a chat can keep it for the next question. */
  readonly changed = output<Ask>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** By what it says: a chat makes its messages anew with each word that arrives, and what was changed here must stay. */
  private readonly key = computed(() => `${keyOf(this.answer())}${JSON.stringify(this.options())}`);
  /** Another answer in its place starts from itself. */
  protected readonly at = linkedSignal(() => {
    this.key();
    return untracked(() => openAnswer(this.answer(), this.data(), this.options()));
  });
  /** The same message in the same place, so a chart moves from one answer to the next. */
  protected readonly message = computed(() => {
    const [answer, now] = [this.answer(), this.at()];
    return now && { ...now.turn.message, id: "message" in answer ? answer.message.id : "answer" };
  });
  protected readonly words = computed(() => {
    const first = this.at()?.turn.message.parts[0];
    return first?.type === "text" ? first.text : "";
  });

  protected show(next: OpenAnswer) {
    this.at.set(next);
    this.host.nativeElement.focus({ preventScroll: true }); // The button pressed may be gone.
    if (next.turn.ok) this.changed.emit(next.turn.ask);
  }
  protected go(to: Part | Step) {
    this.show(this.at()!.go(to));
  }
}
