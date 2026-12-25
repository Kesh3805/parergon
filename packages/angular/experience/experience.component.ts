import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, forwardRef, inject, InjectionToken, input, signal, type Signal } from "@angular/core";
import { createMotionCoordinator, DEFAULT_EXPERIENCE, experienceAttributes, experienceStyle, motionFor, resolveExperience, type Density, type Experience, type ExperienceConfig, type MotionCoordinator, type MotionEvent, type MotionNow, type Profile } from "@parergon/core/experience";

export interface PrgExperience {
  readonly now: Signal<Experience>;
  /** Plays what happens inside it: in order, interruptible, and never more than six at once. */
  readonly coordinator: MotionCoordinator;
}
/** The nearest `<parergon-experience>`. */
export const PRG_EXPERIENCE = new InjectionToken<PrgExperience>("PRG_EXPERIENCE");

const query = () => (typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : undefined);
const readerReduces = () => query()?.matches ?? false;

/** Whether something should move here, now: the reader's setting, then the nearest experience. For a component of yours. */
export function injectMotion(event: MotionEvent): Signal<MotionNow> {
  const around = inject(PRG_EXPERIENCE, { optional: true });
  const reader = signal(readerReduces());
  const asked = query();
  const read = () => reader.set(asked?.matches ?? false);
  asked?.addEventListener?.("change", read);
  inject(DestroyRef).onDestroy(() => asked?.removeEventListener?.("change", read));
  return computed(() => motionFor(around?.now() ?? DEFAULT_EXPERIENCE, event, reader()));
}

/**
 * Sets how everything inside it looks and moves: a profile, a density, how much motion, and recipes of
 * your own, checked. Nest one for a part of the app that should differ. The reader's own setting for
 * reduced motion always wins. Its styles are in `@parergon/angular/experience.css`.
 */
@Component({
  selector: "parergon-experience",
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: PRG_EXPERIENCE, useExisting: forwardRef(() => ParergonExperience) }],
  host: { class: "prg-experience", style: "display: contents", "[style]": "style()" },
  template: `<ng-content />`,
})
export class ParergonExperience implements PrgExperience {
  readonly profile = input<Profile>();
  readonly density = input<Density>();
  readonly motion = input<ExperienceConfig["motion"]>();
  readonly recipes = input<ExperienceConfig["recipes"]>();

  private readonly outer = inject(PRG_EXPERIENCE, { optional: true, skipSelf: true });
  readonly now = computed(() => {
    const [profile, density, motion, recipes] = [this.profile(), this.density(), this.motion(), this.recipes()];
    return resolveExperience(this.outer?.now() ?? DEFAULT_EXPERIENCE, { ...(profile ? { profile } : {}), ...(density ? { density } : {}), ...(motion ? { motion } : {}), ...(recipes ? { recipes } : {}) });
  });
  readonly coordinator = createMotionCoordinator({ experience: this.now, readerReduces });
  protected readonly style = computed(() => experienceStyle(this.now()));

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    effect(() => {
      const attributes = experienceAttributes(this.now());
      for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
      if (!("data-prg-reduce" in attributes)) el.removeAttribute("data-prg-reduce");
    });
    inject(DestroyRef).onDestroy(() => this.coordinator.dispose());
  }
}
