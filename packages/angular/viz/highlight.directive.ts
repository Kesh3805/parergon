import { computed, Directive, inject, InjectionToken, input, signal, type WritableSignal } from "@angular/core";

/** The ids of the series brought forward in a group of charts. */
export const PRG_VIZ_HIGHLIGHT = new InjectionToken<WritableSignal<readonly string[]>>("PrgVizHighlight");

/** Charts and phrases inside share one highlight: point at a series anywhere, see it everywhere. */
@Directive({ selector: "[prgVizGroup]", providers: [{ provide: PRG_VIZ_HIGHLIGHT, useFactory: () => signal<readonly string[]>([]) }] })
export class PrgVizGroup {}

/** A figure or a phrase of yours: highlights these series while it is pointed at or has focus. The class `prg-viz-phrase` gives it the built-in look. */
@Directive({
  selector: "[prgVizHighlight]",
  host: {
    "(pointerenter)": "set(true)",
    "(pointerleave)": "set(false)",
    "(focus)": "set(true)",
    "(blur)": "set(false)",
    "[attr.data-highlighted]": "on() || null",
  },
})
export class PrgVizHighlight {
  readonly prgVizHighlight = input.required<readonly string[]>();
  private readonly group = inject(PRG_VIZ_HIGHLIGHT, { optional: true });
  protected readonly on = computed(() => this.group?.().some((id) => this.prgVizHighlight().includes(id)) ?? false);

  protected set(on: boolean): void {
    this.group?.set(on ? this.prgVizHighlight() : []);
  }
}
