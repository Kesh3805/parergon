import { afterNextRender, ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, Injector, input, linkedSignal, output, signal, untracked } from "@angular/core";
import { ParergonMessage, PrgScope } from "@parergon/angular";
import { keyOf, openAnswer, type Ask, type DeskAnswer, type LoadAnswer, type OpenAnswer, type Part, type Step, type TalkOptions, type Turn } from "@parergon/core/ask";

/** `<parergon-ask-answer [answer]="part.output" [data]="resultOf(messages, part.output.source)" />` */
@Component({
  selector: "parergon-ask-answer",
  imports: [ParergonMessage],
  hostDirectives: [PrgScope],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-ask", style: "display: block", tabindex: "-1", role: "group", "[attr.aria-busy]": "wait() === 'waiting' || null", "[attr.aria-label]": "at()?.turn?.question || 'Answer'" },
  template: `
    @if (at(); as now) {
      @if (now.turn.ok && (now.turn.parts.length || now.turn.choices?.length)) {
        <div class="prg-ask-parts" role="group" aria-label="How it was read">
          @for (c of now.turn.choices ?? []; track c.part) {
            <span class="prg-ask-choice"><span aria-hidden="true">{{ c.options[c.now]!.text }}</span><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.75L6 7.75l3-3" /></svg><select #list [attr.aria-label]="c.label" (change)="go(c.options[+list.value]!)">
              @for (o of c.options; track o.text) { <option [value]="$index" [selected]="$index === c.now">{{ o.text }}</option> }
            </select></span>
          }
          @for (p of now.turn.parts; track $index + " " + p.text) {
            <button type="button" class="prg-ask-part" [attr.aria-label]="'Take away: ' + p.text" (click)="go(p)">{{ p.text }}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg></button>
          }
        </div>
      }
      <parergon-message [message]="message()" mode="planned" />
      @if (now.back || now.turn.next?.length) {
        <div class="prg-ask-next" role="group" [attr.aria-label]="which()">
          @if (now.back; as back) {
            <button type="button" class="prg-ask-back" (click)="show(back)"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 2.5L4 6l3.5 3.5" /></svg>Back</button>
          }
          @for (s of now.turn.next ?? []; track s.text) {
            <button type="button" class="prg-ask-step" (click)="go(s)">{{ s.text }}</button>
          }
        </div>
      }
      @if (wait() === "failed") { <p class="prg-ask-failed" role="alert">That could not be looked up. Try again.</p> }
      <p class="prg-sr" role="status">{{ wait() === "waiting" ? "Looking it up" : pressed() === key() ? words() : "" }}</p>
    }
  `,
})
export class ParergonAskAnswer {
  /** What the desk's tool gave back, or a turn of a talk. */
  readonly answer = input.required<DeskAnswer | Turn>();
  /** The tool result it was worked out from: `resultOf(messages, answer.source)`. */
  readonly data = input<unknown>();
  /**
   * For an answer worked out in a database: sends the question and the new ask to your server, which gives back what
   * `source.answer` gave it. Without it such an answer has no buttons.
   */
  readonly load = input<LoadAnswer>();
  /** As the desk was given them. */
  readonly options = input<Omit<TalkOptions, "say" | "tries">>();
  /** The ask that is shown now, so a chat can keep it for the next question. */
  readonly changed = output<Ask>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  /** By what it says: a chat makes its messages anew with each word that arrives, and what was changed here must stay. */
  protected readonly key = computed(() => `${keyOf(this.answer())}${JSON.stringify(this.options())}${this.data() === undefined}${!this.load()}`);
  /** The answer something was pressed on: only then is there anything to say aloud. */
  protected readonly pressed = signal<string | undefined>(undefined);
  /** Another answer in its place starts from itself. */
  protected readonly at = linkedSignal(() => {
    this.key();
    return untracked(() => openAnswer(this.answer(), this.data(), this.options(), this.load() && ((q, ask) => this.load()!(q, ask))));
  });
  /** The same message in the same place, so a chart moves from one answer to the next. */
  protected readonly message = computed(() => {
    const [answer, now] = [this.answer(), this.at()];
    return now && { ...now.turn.message, id: "message" in answer ? answer.message.id : "answer" };
  });
  /** Meanings to choose from, or ways to go on. */
  protected readonly which = computed(() => (this.at()?.turn.ok === false && this.at()?.turn.next?.some((s) => s.reading) ? "Which is meant" : "Go on"));
  protected readonly words = computed(() => {
    const first = this.at()?.turn.message.parts[0];
    return first?.type === "text" ? first.text : "";
  });

  protected readonly wait = linkedSignal<string, "waiting" | "failed" | undefined>({ source: this.key, computation: () => undefined });
  /** Counts presses, so that a slow answer does not take the place of a newer one. */
  private asked = 0;

  constructor() {
    effect(() => {
      this.key();
      const first = untracked(this.at);
      const mine = ++this.asked;
      if (first?.later) void Promise.resolve(first.go(first.later)).then((n) => { if (mine === this.asked) this.at.set(n); }, () => {});
    });
  }

  protected show(next: OpenAnswer) {
    this.asked++;
    this.wait.set(undefined);
    this.at.set(next);
    this.pressed.set(this.key());
    // The button pressed may be gone. A list that was chosen from stays, and so does the keyboard.
    const { nativeElement: host } = this.host;
    if (!(document.activeElement instanceof HTMLSelectElement && host.contains(document.activeElement))) host.focus({ preventScroll: true });
    // What was pressed stood under the answer, and a tall one starts out of sight.
    afterNextRender({ read: () => this.host.nativeElement.querySelector(".prg-markdown")?.scrollIntoView?.({ block: "nearest" }) }, { injector: this.injector });
    if (next.turn.ok) this.changed.emit(next.turn.ask);
  }
  protected go(to: Part | Step) {
    const next = this.at()!.go(to);
    if (!(next instanceof Promise)) return this.show(next);
    // The last press is the one that counts.
    const mine = ++this.asked;
    this.wait.set("waiting");
    next.then((n) => { if (mine === this.asked) this.show(n); }, () => { if (mine === this.asked) this.wait.set("failed"); });
  }
}
