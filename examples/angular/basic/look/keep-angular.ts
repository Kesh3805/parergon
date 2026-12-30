import { ApplicationRef, ChangeDetectionStrategy, Component, computed, inject, input, signal } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { KeepPlace } from "@parergon/angular/grid";

const off = new URLSearchParams(location.search).has("off");
interface Block { readonly id: number; readonly height: number }
const start: readonly Block[] = Array.from({ length: 30 }, (_, i) => ({ id: i, height: 160 }));
/** Read by one block alone, so that nothing round it is checked when it changes. */
const taller = signal(0);

@Component({
  selector: "keep-block",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section [id]="'b' + block().id" [style.height.px]="height()"><p>Block {{ block().id }} <input [attr.aria-label]="'Field ' + block().id" /></p></section>`,
})
class KeepBlock {
  readonly block = input.required<Block>();
  readonly height = computed(() => this.block().height + (this.block().id === 2 ? taller() : 0));
}
@Component({
  selector: "keep-root",
  imports: [KeepBlock, KeepPlace],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (off) { @for (b of blocks(); track b.id) { <keep-block [block]="b" /> } } @else { <div parergonKeepPlace [follow]="turn()">@for (b of blocks(); track b.id) { <keep-block [block]="b" /> }</div> }`,
})
class Page {
  readonly off = off;
  readonly blocks = signal(start);
  readonly turn = signal(0);
  constructor() {
    const app = inject(ApplicationRef);
    Object.assign(window, {
      change: (blocks: readonly Block[], turn: number) => (this.blocks.set(blocks), this.turn.set(turn), app.tick()),
      inside: (by: number) => (taller.set(by), app.tick()),
    });
  }
}
void bootstrapApplication(Page);
