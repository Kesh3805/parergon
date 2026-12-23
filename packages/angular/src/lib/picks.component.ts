/**
 * Choosing in a chart: what presses on the marks do, and the buttons the keyboard and assistive
 * technology use in their place. Laid over the plot, so nothing moves. The same rules as React's:
 * where a press would be a guess, the mark only follows.
 */
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output, signal } from "@angular/core";
import type { Readout } from "@parergon/core/catalog";

/** A chart's marks (bars, slices or lines, in order) in a shared selection. */
export interface Choice {
  /** The state key the selection lives under; without one there is nothing to choose. */
  readonly key: string | undefined;
  /** The id each mark goes by. */
  readonly ids: readonly string[];
  readonly picked: string | undefined;
  /** Whether a press can say this mark was meant: it has a name, and no other mark has the same one. */
  readonly can: readonly boolean[];
}

export function choiceOf(key: string | undefined, names: readonly unknown[], picked: string | undefined): Choice {
  const ids = names.map(String);
  const count = new Map<string, number>();
  for (const id of ids) count.set(id, (count.get(id) ?? 0) + 1);
  return { key, ids, picked, can: ids.map((id) => key !== undefined && !/^(undefined|null|)$/.test(id) && count.get(id) === 1) };
}

/** How far from a line, in pixels, a press still means it: about a fingertip. */
const NEAR = 24;
/** Lines closer than this where they are pressed cannot be told apart. */
const APART = 2;
/** A pointer that moved further than this was reading along the chart, not pressing. */
const SLOP = 8;

/** The line nearest a point, by the height it is drawn at there. Where two run together, none: the legend tells them apart. */
export function lineAt({ xs, items }: Readout, x: number, y: number): number | undefined {
  const next = xs.findIndex((v) => v >= x);
  const b = next < 0 ? xs.length - 1 : next;
  const a = Math.max(0, next < 0 ? b : b - 1);
  const t = a === b ? 0 : (x - xs[a]!) / (xs[b]! - xs[a]!);
  const far = items[a]!.map((from, i) => {
    const [p, q] = [from.y, items[b]![i]!.y];
    // Beside a gap, only the point that is there counts, close by.
    const at = p !== undefined && q !== undefined ? p + (q - p) * t : p !== undefined && x - xs[a]! < NEAR ? p : q !== undefined && xs[b]! - x < NEAR ? q : undefined;
    return at === undefined ? Infinity : Math.abs(at - y);
  });
  const [first, second] = far.map((_, i) => i).sort((i, j) => far[i]! - far[j]!);
  if (first === undefined || far[first]! > NEAR || (second !== undefined && far[second]! - far[first]! < APART)) return undefined;
  return first;
}

interface Mark {
  readonly id: string;
  readonly i: number;
  readonly name: string;
  readonly left: number;
  readonly wide: number;
  /** The point it reads out while it has focus. */
  readonly at: number | undefined;
}

@Component({
  selector: "prg-picks",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `
    @if (marks(); as open) {
      <div class="prg-picks" [attr.role]="open.length > 1 ? 'toolbar' : 'group'" [attr.aria-label]="'Choose in ' + title()" (keydown)="keys($event)">
        @for (m of open; track m.id) {
          <button type="button" [attr.aria-label]="m.name" [attr.aria-pressed]="m.id === choice().picked" [attr.tabindex]="m.id === tab() ? 0 : -1" [style.left.%]="(100 * m.left) / width()" [style.width.%]="(100 * m.wide) / width()" [style.height.%]="(100 * readout()!.bottom) / height()" (click)="choose.emit(m.i)" (focus)="stop.set(m.id); point.emit(m.at)" (blur)="point.emit(undefined)"></button>
        }
      </div>
    }
  `,
})
export class PrgPicks {
  readonly choice = input.required<Choice>();
  readonly title = input.required<string>();
  readonly line = input.required<boolean>();
  readonly svg = input.required<Element>();
  readonly width = input.required<number>();
  readonly height = input.required<number>();
  /** Absent for a donut, whose slices are found by what is pressed. */
  readonly readout = input<Readout>();
  /** A mark was pressed: it is chosen, or let go if it is the one chosen. */
  readonly choose = output<number>();
  /** Shows a point's reading, as the pointer does. */
  readonly point = output<number | undefined>();

  // One stop for Tab, and the arrow keys go along the bars: a chart of forty is not forty stops.
  protected readonly stop = signal<string | undefined>(undefined);
  /** Several lines, and every slice, have a button in the legend. Bars, and a line alone, are named only here. */
  protected readonly marks = computed<readonly Mark[] | undefined>(() => {
    const readout = this.readout();
    const { ids, can } = this.choice();
    if (!readout || (this.line() && ids.length > 1)) return undefined;
    const { xs } = readout;
    const band = xs.length > 1 ? xs[1]! - xs[0]! : this.width();
    const open = ids.flatMap((id, i): Mark[] => {
      if (!can[i]) return [];
      if (this.line()) return [{ id, i, name: readout.items[0]![0]!.name, left: 0, wide: this.width(), at: undefined }];
      const items = readout.items[i]!;
      return [{ id, i, name: `${readout.at[i]}: ${items.map((r) => (items.length > 1 ? `${r.name} ${r.text}` : r.text)).join(", ")}`, left: xs[i]! - band / 2, wide: band, at: i }];
    });
    return open.length ? open : undefined;
  });
  protected readonly tab = computed(() => {
    const open = this.marks() ?? [];
    return [this.stop(), this.choice().picked].find((id) => open.some((m) => m.id === id)) ?? open[0]?.id;
  });

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender({
      read: () => {
        const svg = this.svg() as SVGSVGElement;
        let from: PointerEvent | undefined;
        const down = (e: PointerEvent) => void (from = e);
        const move = (e: PointerEvent) => {
          if (e.pointerType !== "touch") svg.style.cursor = this.hit(e) === undefined ? "" : "pointer";
        };
        const click = (e: MouseEvent) => {
          if (from && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > SLOP) return;
          const i = this.hit(e);
          if (i === undefined) return;
          const { ids, picked } = this.choice();
          this.choose.emit(i);
          // A finger leaves no pointer behind: let go of a mark, and its reading goes with it.
          if (ids[i] === picked && from?.pointerType === "touch") this.point.emit(undefined);
        };
        svg.addEventListener("pointerdown", down);
        svg.addEventListener("pointermove", move);
        svg.addEventListener("click", click);
        destroy.onDestroy(() => {
          svg.style.cursor = "";
          svg.removeEventListener("pointerdown", down);
          svg.removeEventListener("pointermove", move);
          svg.removeEventListener("click", click);
        });
      },
    });
  }

  private hit(e: MouseEvent): number | undefined {
    const i = this.under(e);
    return i !== undefined && this.choice().can[i] ? i : undefined;
  }

  private under(e: MouseEvent): number | undefined {
    const readout = this.readout();
    if (!readout) {
      const slice = (e.target as Element).closest(".prg-slice");
      return slice ? Number(slice.getAttribute("data-series")) : undefined;
    }
    const box = this.svg().getBoundingClientRect();
    const scale = this.width() / (box.width || this.width());
    const x = (e.clientX - box.left) * scale;
    if (this.line()) return lineAt(readout, x, (e.clientY - box.top) * scale);
    // Anywhere over or under a bar is its own, so a short one is as easy to press as a tall one.
    const { xs } = readout;
    const half = xs.length > 1 ? (xs[1]! - xs[0]!) / 2 : this.width() / 2;
    const i = xs.findIndex((v) => Math.abs(v - x) <= half);
    return i < 0 ? undefined : i;
  }

  protected keys(e: KeyboardEvent): void {
    const all = [...(e.currentTarget as HTMLElement).querySelectorAll("button")];
    const i = all.indexOf(e.target as HTMLButtonElement);
    // Charts run left to right in every language, so the arrows do too.
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    all[Math.min(all.length - 1, Math.max(0, to))]!.focus();
  }
}
