/** CodeBlock, Citation, Image, Checklist and Timeline, each in the markup React writes. */
import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, input, signal, viewChild } from "@angular/core";
import { checkUrl, DEFAULT_LIMITS, type FrameNode } from "@parergon/core";
import { formatCell, formatPoint, rowsOf } from "@parergon/core/catalog";
import { PRG_CONTEXT } from "./context.js";
import { PrgIcon } from "./view.js";

/** Code with a header: what it is, and a copy button. */
@Component({
  selector: "figure[prgCodeBlock]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-codeblock" },
  template: `
    <figcaption class="prg-code-head">
      <span [id]="uid() + '-c'">{{ props().title ?? props().language ?? "Code" }}</span>
      <button type="button" class="prg-code-copy" [attr.data-copied]="copied() ?? null" (click)="copy()"><span aria-live="polite">{{ copied() === "yes" ? "Copied" : copied() === "no" ? "Copy failed" : "Copy" }}</span></button>
    </figcaption>
    <pre #code class="prg-code" tabindex="0" [attr.aria-labelledby]="uid() + '-c'" [attr.data-language]="props().language ?? null"><code>{{ props().code }}</code></pre>
  `,
})
export class PrgCodeBlock {
  readonly node = input.required<FrameNode>();
  readonly uid = input.required<string>();
  protected readonly props = computed(() => this.node().props as { code: string; language?: string; title?: string });
  protected readonly copied = signal<"yes" | "no" | undefined>(undefined);
  private readonly code = viewChild.required<ElementRef<HTMLElement>>("code");
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected async copy(): Promise<void> {
    let said: "yes" | "no" = "yes";
    try {
      await navigator.clipboard.writeText(this.code().nativeElement.textContent ?? "");
    } catch {
      said = "no";
    }
    this.copied.set(said);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.copied.set(undefined), 2000);
  }
}

/** Where words came from. The link is followed only if `urlPolicy` allows it; otherwise the label is plain words. */
@Component({
  selector: "cite[prgCitation]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-citation" },
  template: `@if (href(); as to) {<a [href]="to" rel="noopener noreferrer nofollow" target="_blank">{{ props().label }}</a>} @else {{{ props().label }}}@if (props().source) {<span class="prg-citation-source">, {{ props().source }}</span>}`,
})
export class PrgCitation {
  readonly node = input.required<FrameNode>();
  private readonly context = inject(PRG_CONTEXT, { optional: true });
  protected readonly props = computed(() => this.node().props as { label: string; href?: string; source?: string });
  protected readonly href = computed(() => {
    const { href } = this.props();
    return href !== undefined && checkUrl(href, this.context?.urlPolicyNow(), DEFAULT_LIMITS).ok ? href : undefined;
  });
}

/** Images load only from origins the app lists in `urlPolicy`; anything else shows its text, and nothing is fetched. */
@Component({
  selector: "figure[prgImage]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-image", "[attr.data-size]": "props().size ?? null" },
  template: `
    @if (src(); as from) {<img loading="lazy" [alt]="props().alt" [src]="from" />} @else {<div class="prg-image-blocked">{{ props().alt ? "[image: " + props().alt + "]" : "[image]" }}</div>}
    @if (props().caption) {<figcaption>{{ props().caption }}</figcaption>}
  `,
})
export class PrgImage {
  readonly node = input.required<FrameNode>();
  private readonly context = inject(PRG_CONTEXT, { optional: true });
  protected readonly props = computed(() => this.node().props as { src: unknown; alt: string; caption?: string; size?: string });
  protected readonly src = computed(() => {
    const { src } = this.props();
    const policy = this.context?.urlPolicyNow();
    return (policy?.origins?.length ?? 0) > 0 && typeof src === "string" && checkUrl(src, policy, DEFAULT_LIMITS).ok ? src : undefined;
  });
}

@Component({
  selector: "section[prgChecklist]",
  imports: [PrgIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-checklist", "[attr.aria-labelledby]": "view().title ? uid() + '-h' : null" },
  template: `
    @let v = view();
    @if (v.title) {<h3 class="prg-section-title" [id]="uid() + '-h'">{{ v.title }}<span class="prg-count"> {{ v.count }}</span></h3>}
    <ul>
      @for (item of v.items; track $index) {
        <li [attr.data-done]="item.done"><svg [prgIcon]="item.done ? 'success' : 'todo'"></svg><span>{{ item.label }}<span class="prg-sr">{{ item.done ? " (done)" : " (not done)" }}</span></span></li>
      }
    </ul>
  `,
})
export class PrgChecklist {
  readonly node = input.required<FrameNode>();
  readonly uid = input.required<string>();
  protected readonly view = computed(() => {
    const p = this.node().props as { title?: string; items: unknown; labelKey: string; doneKey: string };
    const items = rowsOf(p.items).map((item) => ({ done: item[p.doneKey] === true, label: formatCell(item[p.labelKey]) }));
    return { title: p.title, items, count: `${items.filter((i) => i.done).length}/${items.length}` };
  });
}

@Component({
  selector: "section[prgTimeline]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-timeline", "[attr.aria-labelledby]": "view().title ? uid() + '-h' : null" },
  template: `
    @let v = view();
    @if (v.title) {<h3 class="prg-section-title" [id]="uid() + '-h'">{{ v.title }}</h3>}
    <ol>
      @for (item of v.items; track $index) {
        <li>@if (item.date !== undefined) {<time [attr.datetime]="item.date">{{ item.at }}</time>} @else {<span>{{ item.at }}</span>}<span class="prg-timeline-label">{{ item.label }}</span></li>
      }
    </ol>
  `,
})
export class PrgTimeline {
  readonly node = input.required<FrameNode>();
  readonly uid = input.required<string>();
  protected readonly view = computed(() => {
    const p = this.node().props as { title?: string; items: unknown; labelKey: string; dateKey: string };
    const items = rowsOf(p.items).map((item) => {
      const date = item[p.dateKey];
      return { label: formatCell(item[p.labelKey]), ...(typeof date === "string" ? { date, at: formatPoint(date) } : { date: undefined, at: formatCell(date) }) };
    });
    return { title: p.title, items };
  });
}
