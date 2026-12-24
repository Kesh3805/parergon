import { ChangeDetectionStrategy, Component, computed, forwardRef, inject, input, type Signal } from "@angular/core";
import type { Frame } from "@parergon/core";
import { sourceLines } from "@parergon/core/catalog";
import { registryFromCatalog, defaultCatalog } from "./catalog.js";
import { PRG_CONTEXT } from "./context.js";
import { PrgNode } from "./node.component.js";
import { PRG_SOURCE_LINES, type PrgSourceLines } from "./state.js";

/** One surface: its nodes, and under each figure the source the app named for it. */
@Component({
  selector: "div[prgSurface]",
  imports: [PrgNode],
  providers: [{ provide: PRG_SOURCE_LINES, useExisting: forwardRef(() => PrgSurface) }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-surface", "[attr.data-surface]": "frame().surfaceId" },
  template: `<prg-node [id]="frame().rootId" [frame]="frame()" [streaming]="streaming()" />`,
})
export class PrgSurface implements PrgSourceLines {
  readonly frame = input.required<Frame>();
  readonly streaming = input(false);
  private readonly context = inject(PRG_CONTEXT, { optional: true });
  /** The same map while the lines say the same, so a frame that changes no source redraws nothing for it. */
  readonly lines: Signal<ReadonlyMap<string, string> | undefined> = computed(() => sourceLines(this.frame(), registryFromCatalog(this.context?.catalogNow() ?? defaultCatalog), this.context?.descriptorsNow()), {
    equal: (a, b) => a === b || (a !== undefined && b !== undefined && JSON.stringify([...a]) === JSON.stringify([...b])),
  });
}
