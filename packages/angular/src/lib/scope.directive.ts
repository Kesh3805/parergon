import { computed, Directive, inject, signal } from "@angular/core";
import { brandStyle } from "@parergon/core/brand";
import { PRG_CONFIG, type ParergonConfig } from "./context.js";

/**
 * Gives an element of its own, outside any message, what a message has: the theme, brand and motion of
 * `provideParergon`, and the class the stylesheets start from. The grid and the charts of
 * `@parergon/angular/viz` stand on it; put it on an element of yours that holds other parts of them.
 */
@Directive({
  selector: "[prgScope]",
  host: {
    class: "prg-message",
    style: "display: block",
    "[style]": "style()",
    "[attr.data-parergon-theme]": "config().theme ?? 'system'",
    "[attr.data-parergon-brand]": "config().brand?.name ?? null",
    "[attr.data-prg-motion]": "config().motion ?? 'auto'",
  },
})
export class PrgScope {
  protected readonly config = inject(PRG_CONFIG, { optional: true }) ?? signal<ParergonConfig>({}).asReadonly();
  protected readonly style = computed(() => brandStyle(this.config().brand));
}
