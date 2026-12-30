/** Holds what a reader is looking at in place while the page round it changes. */
import { afterEveryRender, afterNextRender, DestroyRef, Directive, ElementRef, inject, input, untracked, type DoCheck } from "@angular/core";

interface Place {
  readonly scroll: number;
  readonly atEnd: boolean;
  /** What the reader has in front of them, and how far down the page it is. */
  readonly seen: readonly (readonly [Element, number])[];
}

const NEAR = 8;
/**
 * Goes on the element round a conversation, in a page that scrolls. When something above the reader grows, shrinks or
 * goes, what they are looking at stays where it is on the screen; focus stays on what they are using; and a reader at
 * the end follows new text.
 *
 * Angular has nothing that runs just before the page changes, and a message may change with nothing round it checked.
 * So the place is noted after each render, scroll and change of size, as a distance down the page: scrolling does not change that.
 */
@Directive({ selector: "[parergonKeepPlace]" })
export class KeepPlace implements DoCheck {
  /** Changes when the conversation grows. A reader who is at the end of the page is then taken to the new end. */
  readonly follow = input<unknown>();

  private place: Place | undefined;
  private followed: unknown;
  private focused: Element | null = null;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const gone = inject(DestroyRef);
    afterEveryRender({ mixedReadWrite: () => this.settle() });
    afterNextRender(() => {
      const page = document.documentElement;
      // The browser's own anchoring would correct the same change a second time.
      page.style.setProperty("overflow-anchor", "none");
      let frame = 0;
      const later = (event?: Event) => {
        // Putting a reader back is a scroll too, to where they were.
        if (event?.target === document && page.scrollTop === this.place?.scroll) return;
        frame ||= requestAnimationFrame(() => ((frame = 0), this.note()));
      };
      // In the capturing phase, as a table that scrolls inside the page tells nobody above it.
      document.addEventListener("scroll", later, { capture: true, passive: true });
      window.addEventListener("resize", later);
      // What a reader opens, or a picture that arrives, is a change of theirs or the browser's, and is not taken back.
      const sizes = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(() => later());
      sizes?.observe(host);
      gone.onDestroy(() => {
        cancelAnimationFrame(frame);
        document.removeEventListener("scroll", later, { capture: true });
        window.removeEventListener("resize", later);
        sizes?.disconnect();
        page.style.removeProperty("overflow-anchor");
        document.body.style.removeProperty("min-height");
      });
    });
  }

  /** Rows that change places are moved, and a browser takes focus from an element that is moved. */
  ngDoCheck(): void {
    this.focused = typeof document === "undefined" ? null : document.activeElement;
  }

  private settle(): void {
    const had = this.focused;
    this.focused = null;
    const now = document.activeElement;
    // Only when nothing else has it: a field that takes focus as it appears keeps it.
    if (had instanceof HTMLElement && had !== document.body && had.isConnected && (!now || now === document.body)) had.focus({ preventScroll: true });

    const page = document.documentElement;
    const follow = untracked(this.follow);
    const grew = !Object.is(follow, this.followed);
    this.followed = follow;
    const { place } = this;
    if (place?.atEnd && grew) {
      document.body.style.removeProperty("min-height");
      page.scrollTop = page.scrollHeight;
    } else {
      const held = place?.seen.find(([el]) => el.isConnected);
      const moved = held ? held[0].getBoundingClientRect().top + page.scrollTop - held[1] : 0;
      if (Math.abs(moved) >= 1) page.scrollTop += moved;
    }
    this.note();
  }

  private note(): void {
    const page = document.documentElement;
    const top = page.scrollTop;
    const bottom = top + page.clientHeight;
    document.body.style.removeProperty("min-height");
    const atEnd = page.scrollHeight - bottom < NEAR;
    // A page that gets shorter would pull its reader up with it.
    document.body.style.minHeight = `${bottom}px`;
    if (page.scrollTop < top) page.scrollTop = top;
    const seen: [Element, number][] = [];
    const add = (el: Element | null) => {
      if (!el || el === document.body || el === page) return;
      const { top: from, bottom: to } = el.getBoundingClientRect();
      if (to > 0 && from < page.clientHeight) seen.push([el, from + page.scrollTop]);
    };
    // What has focus is what is being used. Without it, what is a third of the way down, then further.
    add(document.activeElement);
    if (typeof document.elementFromPoint === "function") for (const part of [0.33, 0.5, 0.15, 0.7]) add(document.elementFromPoint(page.clientWidth / 2, page.clientHeight * part));
    this.place = { scroll: page.scrollTop, atEnd, seen };
  }
}
