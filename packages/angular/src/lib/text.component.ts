import { NgComponentOutlet } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from "@angular/core";
import { displayableText } from "@parergon/core";
import { PRG_CONTEXT, renderError } from "./context.js";
import { PrgMarkdown } from "./markdown.component.js";

/** Readable, unparsed text, in the same paragraphs Markdown will use. The words that are left when nothing else can be drawn. */
@Component({
  selector: "prg-plain-text",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-markdown prg-plain", style: "display: block" },
  template: `@for (p of paragraphs(); track $index) {<p>{{ p }}</p>}`,
})
export class PrgPlainText {
  readonly text = input.required<string>();
  readonly streaming = input(false);
  protected readonly paragraphs = computed(() =>
    displayableText(this.text(), this.streaming())
      .split(/\n[^\S\n]*\n\s*/)
      .filter((p) => p.trim() !== "")
      .map((p) => p.trimEnd()),
  );
}

/** Says once that something failed to draw, and tries it again when `watch` changes. It draws nothing itself. */
@Component({ selector: "prg-failed", changeDetection: ChangeDetectionStrategy.OnPush, host: { style: "display: none" }, template: `` })
export class PrgFailed {
  readonly type = input.required<string>();
  readonly error = input.required<unknown>();
  readonly retry = input.required<() => void>();
  /** Where it failed, for the diagnostic. */
  readonly at = input<Parameters<typeof renderError>[2]>();
  readonly watch = input.required<string | object>();

  constructor() {
    const context = inject(PRG_CONTEXT, { optional: true });
    let first: string | object | undefined;
    effect(() => {
      const watched = this.watch();
      if (first === undefined) {
        first = watched;
        context?.report(renderError(this.type(), this.error(), this.at()));
      } else if (first !== watched) this.retry()();
    });
  }
}

/** Text as Markdown: the built-in renderer, or the app's own. If the app's own fails, the words are still read. */
@Component({
  selector: "prg-text",
  imports: [NgComponentOutlet, PrgFailed, PrgMarkdown, PrgPlainText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `
    @if (own(); as component) {
      @boundary {
        <ng-container *ngComponentOutlet="component; inputs: { text: text(), streaming: streaming() }" />
      } @error (let error; retry = $reset) {
        <prg-plain-text [text]="text()" [streaming]="streaming()" /><prg-failed type="Markdown" [error]="error" [retry]="retry" [watch]="streaming() ? 'more' : text()" />
      }
    } @else {
      <prg-markdown [text]="text()" [streaming]="streaming()" [urlPolicy]="policy()" [within]="within()" />
    }
  `,
})
export class PrgText {
  readonly text = input.required<string>();
  readonly streaming = input(false);
  /** All the pieces of Markdown in the answer, where a link in one may lead to a heading in another. */
  readonly within = input<readonly string[]>();
  private readonly context = inject(PRG_CONTEXT, { optional: true });
  protected readonly own = computed(() => this.context?.markdownNow());
  protected readonly policy = computed(() => this.context?.urlPolicyNow());
}
