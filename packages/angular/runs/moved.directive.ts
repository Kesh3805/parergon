import { afterRenderEffect, Directive, ElementRef, inject, InjectionToken, input } from "@angular/core";
import { PRG_EXPERIENCE } from "@parergon/angular/experience";
import type { MotionEvent } from "@parergon/core/experience";

/** Whether the run was on the page before this happened, and is not drawn from history. */
export const PRG_LIVE_RUN = new InjectionToken<{ readonly watched: boolean }>("PRG_LIVE_RUN");

/** Asks the nearest experience for a motion when what happened changes: `[prgMoved]="'tool.start'" thing="step:1" at="start"`. */
@Directive({ selector: "[prgMoved]" })
export class PrgMoved {
  readonly prgMoved = input<MotionEvent>();
  readonly thing = input.required<string>();
  readonly at = input.required<string>();

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const coordinator = inject(PRG_EXPERIENCE, { optional: true })?.coordinator;
    const run = inject(PRG_LIVE_RUN, { optional: true });
    if (!coordinator) return;
    afterRenderEffect({
      write: () => {
        const [event, target, at] = [this.prgMoved(), this.thing(), this.at()];
        if (event && run?.watched) coordinator.request({ id: `${target}#${at}`, event, target }, el);
      },
    });
  }
}
