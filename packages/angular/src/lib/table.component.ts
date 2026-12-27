import { afterRenderEffect, ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, viewChild } from "@angular/core";
import type { FrameNode } from "@parergon/core";
import { fitRows } from "@parergon/core/catalog";
import { newRows } from "./motion.js";
import { table } from "./view.js";

/** A table of the app's rows. With a `selectKey`, a row's name is a toggle that picks it for every part sharing the key. */
@Component({
  selector: "div[prgTable]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-scroll", tabindex: "0", role: "region", "[attr.aria-label]": "view().caption" },
  template: `
    @let t = view();
    <table class="prg-table">
      <caption><span>{{ t.caption }}</span></caption>
      <thead><tr>@for (h of t.head; track h.key) { <th scope="col" [attr.data-align]="h.align">{{ h.label }}</th> }</tr></thead>
      <tbody #body>
        @for (r of t.rows; track r.key) {
          @let on = r.pick !== undefined && r.pick === picked();
          @if (r.head) {<tr class="prg-group"><th scope="colgroup" [attr.colspan]="t.head.length"><span>{{ r.head }}</span></th></tr>}
          <tr [attr.data-picked]="on || null" [attr.data-total]="r.total || null">
            @for (c of r.cells; track c.key; let first = $first) {
              @if (first) {
                <th scope="row" [attr.data-align]="c.align" [attr.data-long]="c.long || null" [attr.data-label]="c.name" [attr.data-title]="c.title || null">@if (r.pick !== undefined && selectKey()) {<button type="button" class="prg-pick" [attr.aria-pressed]="on" (click)="pick.emit(on ? null : r.pick!)">{{ c.text }}</button>} @else {{{ c.text }}}</th>
              } @else { <td [attr.data-align]="c.align" [attr.data-long]="c.long || null" [attr.data-label]="c.name" [attr.data-title]="c.title || null">@if (c.mark) {<span class="prg-mark" [attr.data-tone]="c.mark">{{ c.text }}</span>} @else {{{ c.text }}}</td> }
            }
          </tr>
        } @empty {
          <tr><td [attr.colspan]="t.head.length">{{ t.empty }}</td></tr>
        }
      </tbody>
    </table>
  `,
})
export class PrgTable {
  readonly node = input.required<FrameNode>();
  readonly picked = input<string>();
  readonly selectKey = input<string>();
  readonly pick = output<string | null>();
  protected readonly view = computed(() => table(this.node()));
  private readonly body = viewChild<ElementRef<HTMLElement>>("body");

  constructor() {
    const box = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterRenderEffect((onCleanup) => {
      const { how } = this.view();
      if (!how) return void box.removeAttribute("data-stack");
      let needs = fitRows(box, how);
      if (typeof ResizeObserver === "undefined") return;
      const seen = new ResizeObserver(() => { needs = fitRows(box, how, needs); });
      seen.observe(box);
      onCleanup(() => seen.disconnect());
    });
    newRows(
      this.body,
      computed(() => this.view().rows.flatMap((r) => (r.head ? [`${r.key} head`, r.key] : [r.key]))),
    );
  }
}
