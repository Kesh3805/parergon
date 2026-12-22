/**
 * Choosing in a chart: what presses on the marks do, and the buttons the keyboard and assistive
 * technology use in their place. Loaded when a chart with a `selectKey` is drawn (index.tsx), and laid
 * over the plot, so nothing moves when it arrives. Legend names are buttons already, without this.
 *
 * It imports nothing from the first load, which a bundler would otherwise split; what it needs is handed to it.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";

/** A chart's marks (bars, slices or lines, in order) in a shared selection. */
export interface Choice {
  /** The state key the selection lives under; without one there is nothing to choose. */
  readonly key: string | undefined;
  /** The id each mark goes by. */
  readonly ids: readonly string[];
  readonly picked: string | undefined;
  /** Whether a press can say this mark was meant. */
  readonly can: (i: number) => boolean;
  /** Chooses a mark, or lets it go if it is the one chosen. */
  readonly set: (i: number) => void;
}

interface PicksProps {
  readonly choice: Choice;
  readonly title: string;
  readonly line: boolean;
  readonly plot: RefObject<HTMLElement | null>;
  readonly width: number;
  readonly height: number;
  /** Absent for a donut, whose slices are found by what is pressed. */
  readonly readout?: { readonly xs: readonly number[]; readonly title: (i: number) => string; readonly items: (i: number) => readonly { readonly name: string; readonly text: string; readonly y?: number }[]; readonly bottom: number } | undefined;
  /** Shows a point's reading, as the pointer does. */
  readonly point: (i: number | undefined) => void;
}

/** How far from a line, in pixels, a press still means it: about a fingertip. */
const NEAR = 24;
/** Lines closer than this where they are pressed cannot be told apart. */
const APART = 2;
/** A pointer that moved further than this was reading along the chart, not pressing. */
const SLOP = 8;

/** The line nearest a point, by the height it is drawn at there. Where two run together, none: the legend tells them apart. */
function lineAt({ xs, items }: NonNullable<PicksProps["readout"]>, x: number, y: number): number | undefined {
  const next = xs.findIndex((v) => v >= x);
  const b = next < 0 ? xs.length - 1 : next;
  const a = Math.max(0, next < 0 ? b : b - 1);
  const t = a === b ? 0 : (x - xs[a]!) / (xs[b]! - xs[a]!);
  const to = items(b);
  const far = items(a).map((from, i) => {
    const [p, q] = [from.y, to[i]!.y];
    // Beside a gap, only the point that is there counts, close by.
    const at = p !== undefined && q !== undefined ? p + (q - p) * t : p !== undefined && x - xs[a]! < NEAR ? p : q !== undefined && xs[b]! - x < NEAR ? q : undefined;
    return at === undefined ? Infinity : Math.abs(at - y);
  });
  const order = far.map((_, i) => i).sort((i, j) => far[i]! - far[j]!);
  const [first, second] = order;
  if (first === undefined || far[first]! > NEAR || (second !== undefined && far[second]! - far[first]! < APART)) return undefined;
  return first;
}

export default function Picks(props: PicksProps) {
  const { choice, title, line, plot, width, height, readout, point } = props;
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const svg = plot.current?.querySelector("svg");
    if (!svg) return undefined;
    const hit = (e: MouseEvent): number | undefined => {
      const i = under(e);
      return i !== undefined && latest.current.choice.can(i) ? i : undefined;
    };
    const under = (e: MouseEvent): number | undefined => {
      const { line, readout, width } = latest.current;
      if (!readout) {
        const slice = (e.target as Element).closest(".prg-slice");
        return slice ? Number(slice.getAttribute("data-series")) : undefined;
      }
      const box = svg.getBoundingClientRect();
      const scale = width / (box.width || width);
      const x = (e.clientX - box.left) * scale;
      const y = (e.clientY - box.top) * scale;
      if (line) return lineAt(readout, x, y);
      // Anywhere over or under a bar is its own, so a short one is as easy to press as a tall one.
      const { xs } = readout;
      const half = xs.length > 1 ? (xs[1]! - xs[0]!) / 2 : width / 2;
      const i = xs.findIndex((v) => Math.abs(v - x) <= half);
      return i < 0 ? undefined : i;
    };
    let from: PointerEvent | undefined;
    const down = (e: PointerEvent) => {
      from = e;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "touch") svg.style.cursor = hit(e) === undefined ? "" : "pointer";
    };
    const click = (e: MouseEvent) => {
      if (from && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > SLOP) return;
      const i = hit(e);
      if (i === undefined) return;
      const { choice, point } = latest.current;
      choice.set(i);
      // A finger leaves no pointer behind: let go of a mark, and its reading goes with it.
      if (choice.ids[i] === choice.picked && from?.pointerType === "touch") point(undefined);
    };
    svg.addEventListener("pointerdown", down);
    svg.addEventListener("pointermove", move);
    svg.addEventListener("click", click);
    return () => {
      svg.style.cursor = "";
      svg.removeEventListener("pointerdown", down);
      svg.removeEventListener("pointermove", move);
      svg.removeEventListener("click", click);
    };
  }, [plot]);

  // One stop for Tab, and the arrow keys go along the bars: a chart of forty is not forty stops.
  const [stop, setStop] = useState<string>();
  // Several lines, and every slice, have a button in the legend. Bars, and a line alone, are named only here.
  if (!readout || (line && choice.ids.length > 1)) return null;
  const { xs } = readout;
  const band = xs.length > 1 ? xs[1]! - xs[0]! : width;
  const open = choice.ids.flatMap((id, i): { id: string; i: number; name: string; left: number; wide: number; at?: number }[] => {
    if (!choice.can(i)) return [];
    if (line) return [{ id, i, name: readout.items(0)[0]!.name, left: 0, wide: width }];
    const items = readout.items(i);
    return [{ id, i, name: `${readout.title(i)}: ${items.map((r) => (items.length > 1 ? `${r.name} ${r.text}` : r.text)).join(", ")}`, left: xs[i]! - band / 2, wide: band, at: i }];
  });
  if (open.length === 0) return null;
  const has = (id: string | undefined) => open.some((m) => m.id === id);
  const tab = has(stop) ? stop : has(choice.picked) ? choice.picked : open[0]!.id;
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = [...e.currentTarget.querySelectorAll("button")];
    const i = all.indexOf(e.target as HTMLButtonElement);
    // Charts run left to right in every language, so the arrows do too.
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    all[Math.min(all.length - 1, Math.max(0, to))]!.focus();
  };
  const many = open.length > 1;
  return (
    <div className="prg-picks" role={many ? "toolbar" : "group"} aria-label={`Choose in ${title}`} onKeyDown={keys}>
      {open.map((m) => (
        <button
          key={m.id}
          type="button"
          aria-label={m.name}
          aria-pressed={m.id === choice.picked}
          tabIndex={m.id === tab ? 0 : -1}
          style={{ left: `${(100 * m.left) / width}%`, width: `${(100 * m.wide) / width}%`, height: `${(100 * readout.bottom) / height}%` }}
          onClick={() => choice.set(m.i)}
          onFocus={() => {
            setStop(m.id);
            point(m.at);
          }}
          onBlur={() => point(undefined)}
        />
      ))}
    </div>
  );
}
