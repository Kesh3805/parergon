import { isPlatformServer } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, NgZone, PLATFORM_ID, signal, untracked } from "@angular/core";
import { defaultCatalog, PRG_CONTEXT, type Catalog, type CatalogEntry, type PrgPart } from "@parergon/angular";
import { html, mount, UNAVAILABLE, type CardView, type Drawing } from "@parergon/cards";
import type { ComponentDefinition } from "@parergon/core";

const drawings = new WeakMap<ComponentDefinition, Drawing>();

/** One of the cards every renderer shares. It is drawn from the React package's source, by a small renderer that comes with it. */
@Component({
  selector: "prg-card",
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The server's drawing is drawn again by the browser, not taken over.
  host: { style: "display: contents", ngSkipHydration: "true", "[attr.data-failed]": "check()" },
  template: "",
})
export class PrgCard {
  readonly part = input.required<PrgPart>();
  private readonly context = inject(PRG_CONTEXT);
  private readonly failure = signal<{ readonly error: unknown } | undefined>(undefined);
  private readonly drawing = computed(() => {
    const entry = this.context.catalogNow()[this.part().node.type];
    const drawing = entry && drawings.get(entry.definition);
    if (!drawing) throw new Error(`No card is drawn for ${this.part().node.type}`);
    return drawing;
  });
  private readonly view = computed((): CardView => {
    const part = this.part();
    const actions = new Map(
      Object.keys(part.props).map((prop) => {
        const handle = part.action(prop);
        const state = handle.state();
        const kept = handle.confirmText() ? { confirmText: handle.confirmText(), sends: handle.asked() } : {};
        return [prop, { state: handle.available() ? state : UNAVAILABLE, run: () => this.now(handle.run), cancel: () => this.now(handle.cancel), confirm: () => this.now(handle.confirm), ...kept }];
      }),
    );
    const nothing = { state: UNAVAILABLE, run: () => undefined, cancel: () => undefined, confirm: () => undefined };
    const url = this.context.urlPolicyNow();
    return { node: part.node, state: part.state, action: (prop) => actions.get(prop) ?? nothing, idPrefix: part.idPrefix, policy: { actions: [], ...(url ? { url } : {}) }, streaming: part.streaming, live: this.context.arrival.moves() };
  });

  private redraw: (() => void) | undefined;
  /** Shown before the next press can come: an approval that was given can no longer be declined. */
  private now(act: () => void): void {
    act();
    // Not on the spot, because a card may act while it is being drawn. A press is an event of its own, and comes after this.
    queueMicrotask(() => this.redraw?.());
  }

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const zone = inject(NgZone);
    const server = isPlatformServer(inject(PLATFORM_ID));
    let on: { readonly drawing: Drawing; readonly root: ReturnType<typeof mount> } | undefined;
    const failed = (error: unknown) => untracked(() => this.failure.set({ error }));
    effect(() => {
      const [drawing, view] = [this.drawing(), this.view()];
      untracked(() => {
        if (server) {
          try {
            // Text and attributes are escaped as they are written; nothing in a card is raw HTML.
            el.innerHTML = html(drawing, view);
          } catch (error) {
            failed(error);
          }
          return;
        }
        zone.runOutsideAngular(() => {
          if (on?.drawing !== drawing) {
            on?.root.remove();
            on = { drawing, root: mount(drawing, el, failed) };
          }
          on.root.draw(view);
          this.redraw = () => untracked(() => zone.runOutsideAngular(() => on?.root.draw(this.view())));
        });
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.redraw = undefined;
      on?.root.remove();
    });
  }

  /** Thrown where the message can catch it: it shows the card's words, and the rest of the answer stays. */
  protected check(): null {
    const failure = this.failure();
    if (failure) throw failure.error;
    return null;
  }
}

type Cards = { readonly [type: string]: { readonly definition: ComponentDefinition; readonly component?: Drawing; readonly fallbackText?: (props: never) => string } };

const made = new WeakMap<ComponentDefinition, CatalogEntry>();
/** The same cards as a catalog for `provideParergon` or a message. A general component among them is this package's own. */
export function drawable(cards: Cards): Catalog {
  return Object.freeze(
    Object.fromEntries(
      Object.entries(cards).map(([type, { definition, component, fallbackText }]) => {
        if (!component) return [type, defaultCatalog[type]!];
        let entry = made.get(definition);
        if (!entry) {
          drawings.set(definition, component);
          entry = Object.freeze({ definition, component: PrgCard, ...(fallbackText ? { fallbackText } : {}) }) as unknown as CatalogEntry;
          made.set(definition, entry);
        }
        return [type, entry];
      }),
    ),
  );
}
