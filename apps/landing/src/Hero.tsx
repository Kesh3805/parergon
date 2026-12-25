/** The first screen: an answer, and a ribbon from each part of it back to the value it came from. */
import { compose } from "@parergon/core";
import { ParergonMessage, type DataDescriptor, type JsonValue } from "@parergon/react";
import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useDeferredValue, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { ANSWERS, type Asked } from "./asks";
import type { Strip } from "./ribbons";
import { coloured } from "./Json";
import { useBands, useNarrow } from "./useBands";

interface Month {
  readonly month: string;
  readonly revenue: number;
}
type Shown = Asked;
const { months: MONTHS } = ANSWERS.sales.data as unknown as { months: readonly Month[] };
const SAYS = (ANSWERS.sales.says as readonly DataDescriptor[]).slice(0, 2);
/** Laid out by Parergon from the descriptions, once, and put after the words. */
const LAID = compose({ messageId: "sales", data: ANSWERS.sales.data as JsonValue, descriptors: SAYS, text: "", surfaceId: "plan" }).surface!;
/** Which node of the answer each part of the data ends in. */
const TIES: Record<Shown, Record<string, string>> = {
  sales: { total: "d0.kpi", months: "d1.line" },
  trip: { flight: "flight", days: "days" },
  shop: { ridge: "ridge", meadow: "meadow" },
};
const SHOWN = Object.keys(TIES) as Shown[];
const WORDS: Record<Shown, string> = { sales: "Sales dipped in February, then grew every month to June.", trip: ANSWERS.trip.words, shop: ANSWERS.shop.words };

const planned = (id: Shown) => ({
  id,
  status: "complete",
  parts: [
    { type: "text", id: "t", text: WORDS[id] },
    { type: "surface", id: "plan", surface: id === "sales" ? LAID : { id: "plan", revision: 0, rootId: "root", nodes: ANSWERS[id].nodes } },
  ],
});
const MESSAGES = Object.fromEntries(SHOWN.map((id) => [id, planned(id)])) as Record<Shown, never>;

/* The data, a line at a time -------------------------------------------------------------- */

interface Line {
  readonly text: string;
  /** The strip that starts here. */
  readonly key?: string;
  readonly part?: string;
  /** A month whose number can be dragged. */
  readonly month?: number;
}
/** An object's fields, as many to a line as fit. */
function packed(value: object) {
  const out: string[] = [];
  for (const [name, v] of Object.entries(value)) {
    const field = `"${name}": ${JSON.stringify(v)}`;
    if (out.length && out.at(-1)!.length + field.length < 40) out[out.length - 1] += `, ${field}`;
    else out.push(field);
  }
  return out;
}
function linesOf(id: Shown, data: Record<string, JsonValue>): Line[] {
  const keys = Object.entries(data);
  return [
    { text: "{" },
    ...keys.flatMap(([part, value], k): Line[] => {
      const comma = k < keys.length - 1 ? "," : "";
      if (typeof value !== "object") return [{ text: `  "${part}": ${JSON.stringify(value)}${comma}`, part, key: part }];
      const list = Array.isArray(value);
      const inside = list ? value.map((item) => JSON.stringify(item).replace(/("(?:[^"\\]|\\.)*")|([:,])/g, (_, text, mark) => text ?? `${mark} `)) : packed(value as object);
      return [
        { text: `  "${part}": ${list ? "[" : "{"}`, part },
        ...inside.map((text, row) => ({ text: `    ${text}${row < inside.length - 1 ? "," : ""}`, part, key: `${part}/${row}`, ...(id === "sales" ? { month: row } : {}) })),
        { text: `  ${list ? "]" : "}"}${comma}`, part },
      ];
    }),
    { text: "}" },
  ];
}

const LEAST = 100_000;
const MOST = 900_000;
const STEP = 1000;
const NAMES = ["January", "February", "March", "April", "May", "June"];
/** What the sentence says, checked against the months: this page can, because it knows this one sentence. */
const holds = (m: readonly Month[]) => m[1]!.revenue < m[0]!.revenue && m.every((x, i) => i < 2 || x.revenue > m[i - 1]!.revenue);
const money = (n: number) => `$${n.toLocaleString("en-US")}`;

/** A number in the data that can be dragged, or moved with the arrow keys. What is drawn from it follows. */
function Amount({ value, row, onChange, onTrace }: { readonly value: number; readonly row: number; readonly onChange: (row: number, value: number) => void; readonly onTrace: (key: string | undefined) => void }) {
  const from = useRef<{ readonly x: number; readonly value: number }>(undefined);
  const drop = () => {
    from.current = undefined;
  };
  const go = (next: number) => onChange(row, Math.max(LEAST, Math.min(MOST, Math.round(next / STEP) * STEP)));
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 50, PageDown: -50 }[e.key];
    if (e.key === "Home") go(LEAST);
    else if (e.key === "End") go(MOST);
    else if (by) go(value + by * STEP);
    else return;
    e.preventDefault();
  };
  return (
    <span
      className="amount"
      role="slider"
      tabIndex={0}
      aria-label={`${NAMES[row]} revenue in the data`}
      aria-valuemin={LEAST}
      aria-valuemax={MOST}
      aria-valuenow={value}
      aria-valuetext={money(value)}
      onKeyDown={keys}
      onFocus={() => onTrace(`months/${row}`)}
      onBlur={() => onTrace(undefined)}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        from.current = { x: e.clientX, value };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => from.current && go(from.current.value + (e.clientX - from.current.x) * 1500)}
      onPointerUp={drop}
      onPointerCancel={drop}
    >
      {value}
    </span>
  );
}

/* The answer ------------------------------------------------------------------------------- */

const Drawn = memo(function Drawn({ id, data }: { readonly id: Shown; readonly data: JsonValue }) {
  return <ParergonMessage message={MESSAGES[id]} data={data} mode="planned" />;
});

interface Place {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export function Hero({ bar }: { readonly bar: ReactNode }) {
  const [asked, setAsked] = useState<Shown>("sales");
  const [months, setMonths] = useState(MONTHS);
  const [trace, setTrace] = useState<string>();
  /** How many answers are made. The others are made one by one while nothing else happens, so a question is answered at once. */
  const [ready, setReady] = useState(1);
  const narrow = useNarrow();
  const scene = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const over = useRef<SVGSVGElement>(null);
  const bands = useBands(canvas);
  const changed = months !== MONTHS;
  /** The month last changed, to show where it was. */
  const [moved, setMoved] = useState<number>();
  /** The sentence is false now. The figures are not: they are drawn from the data. */
  const wrong = asked === "sales" && !holds(months);

  const data = useMemo(() => {
    const total = months.reduce((sum, m) => sum + m.revenue, 0);
    return { sales: { total, months } as unknown as JsonValue, trip: ANSWERS.trip.data as JsonValue, shop: ANSWERS.shop.data as unknown as JsonValue };
  }, [months]);
  // While a number is dragged on a slow machine, the number keeps up and the chart follows.
  const drawnFrom = useDeferredValue(data);
  const lines = useMemo(() => linesOf(asked, data[asked] as Record<string, JsonValue>), [asked, data]);

  const parts = Object.keys(TIES[asked]);
  const strips = useCallback((): Strip[] => {
    const root = scene.current!;
    const box = root.getBoundingClientRect();
    const at = (el: Element): Place => {
      const r = el.getBoundingClientRect();
      return { left: r.left - box.left, top: r.top - box.top, width: r.width, height: r.height };
    };
    const live = root.querySelector(`[data-answer="${asked}"]`)!;
    const node = (id: string) => at(live.querySelector(`[data-prg-node="${id}"]`)!.firstElementChild!);
    const sheet = at(root.querySelector(".sheet")!);
    const card = at(live.querySelector(".prg-surface")!);
    const rows = [...root.querySelectorAll<HTMLElement>("[data-key]")].map((el) => ({ key: el.dataset["key"]!, part: el.dataset["part"]!, at: at(el) }));
    const said = at(live.querySelector(".prg-markdown")!);
    const says = at(root.querySelector(".says")!);
    bands.current!.down = narrow;
    bands.current!.size(box.width, box.height);
    const out: Strip[] = [];
    let n = 0;
    parts.forEach((part) => {
      const mine = rows.filter((r) => r.part === part);
      const end = node(TIES[asked][part]!);
      const inset = Math.min(26, end.height * 0.16);
      const each = (end.height - inset * 2) / mine.length;
      mine.forEach((row, i) => {
        const key = `s${n++}`;
        const look = { tone: i % 2 ? "red" : "deep", pinch: 0.42 } as const;
        if (narrow) {
          // One bundle, side by side, from under the data to the top of the answer.
          const [w0, w1] = [sheet.width * 0.5, sheet.width * 0.78];
          const [k, of] = [rows.indexOf(row), rows.length];
          const across = (w: number) => sheet.left + sheet.width / 2 + ((k + 0.5) / of - 0.5) * w;
          out.push({ key, a: [sheet.top + sheet.height - 26, across(w0), w0 / of - 2], b: [card.top + 30, across(w1), w1 / of - 5], ...look, pinch: 0.1 });
          return;
        }
        out.push({
          key,
          a: [sheet.left + sheet.width - 34, row.at.top + row.at.height / 2, Math.min(row.at.height - 3, 20)],
          b: [card.left + 26, mine.length > 1 ? end.top + inset + each * (i + 0.5) : end.top + Math.min(end.height / 2, 52), mine.length > 1 ? Math.min(each - 5, 46) : Math.min(end.height - inset, 54)],
          ...look,
        });
      });
    });
    // The model's own words: pale, and only as far as the sentence.
    if (!narrow) out.push({ key: "words", tone: "pale", a: [says.left + says.width - 34, says.top + says.height / 2, 24], b: [said.left - 16, said.top + Math.min(said.height / 2, 14), 18], pinch: 0.42, reach: wrong ? 0.7 : 1 });
    return out;
  }, [asked, narrow, bands, wrong]);

  /** The key of a strip is its place in the row, so a ribbon has somewhere to go when the question changes. */
  const nameOf = useCallback((key: string) => (key === "words" ? key : `s${lines.filter((l) => l.key).findIndex((l) => l.key === key)}`), [lines]);

  const first = useRef(true);
  useLayoutEffect(() => {
    if (!bands.current) return;
    bands.current.set(strips(), first.current ? "unroll" : "move");
    first.current = false;
  }, [strips]);
  useEffect(() => {
    // Made here the first time: the ribbons are made after the page is, by an effect of its own.
    if (first.current && bands.current) {
      bands.current.set(strips(), "unroll");
      first.current = false;
    }
    let calls = 0;
    const seen = new ResizeObserver(() => {
      if (calls++) bands.current?.set(strips(), "jump");
    });
    seen.observe(scene.current!);
    void document.fonts.ready.then(() => bands.current?.set(strips(), "jump"));
    return () => seen.disconnect();
  }, [strips, bands]);
  useEffect(() => {
    if (ready >= SHOWN.length) return;
    const later = () => startTransition(() => setReady((n) => n + 1));
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(later, { timeout: 2500 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(later, 1200);
    return () => clearTimeout(id);
  }, [ready]);

  /** Where a value is drawn: its point on the line, or its row in the list, or the card's figure. */
  const placeOf = useCallback(
    (key: string): readonly [number, number] | undefined => {
      const box = scene.current!.getBoundingClientRect();
      const [part, row] = key.split("/") as [string, string | undefined];
      const node = scene.current!.querySelector(`[data-answer="${asked}"] [data-prg-node="${TIES[asked][part]}"]`);
      if (!node) return undefined;
      const line = asked === "sales" && row !== undefined ? [...node.querySelectorAll<SVGPathElement>("svg path")].find((p) => (p.getAttribute("d")?.match(/[ML]/g)?.length ?? 0) > 5) : undefined;
      const point = line?.getAttribute("d")!.match(/-?[\d.]+,-?[\d.]+/g)?.[Number(row)];
      if (line && point) {
        const [x, y] = point.split(",").map(Number);
        const on = new DOMPoint(x, y).matrixTransform(line.getScreenCTM()!);
        return [on.x - box.left, on.y - box.top];
      }
      const item = row === undefined ? node.querySelector(".prg-kpi-value") : node.querySelectorAll("li")[Number(row)];
      const r = (item ?? node.firstElementChild!).getBoundingClientRect();
      return [r.left - box.left - (item ? 14 : 0), r.top - box.top + (item ? r.height / 2 : 40)];
    },
    [asked],
  );

  useLayoutEffect(() => {
    bands.current?.only(trace === undefined ? undefined : nameOf(trace));
    const place = trace === undefined || trace === "words" ? undefined : placeOf(trace);
    const [ring, thread] = [over.current!.querySelector(".ring")!, over.current!.querySelector(".way")!];
    over.current!.toggleAttribute("data-on", place !== undefined);
    if (!place) return;
    ring.setAttribute("transform", `translate(${place[0]} ${place[1]})`);
    const strip = strips().find((s) => s.key === nameOf(trace!));
    if (!strip || narrow) return void thread.setAttribute("d", "");
    // From the edge of the card, where the ribbon goes under it, on to the point itself.
    const [x, y] = [strip.b[0] - 26, strip.b[1]];
    const by = Math.max(24, (place[0] - x) * 0.5);
    thread.setAttribute("d", `M${x} ${y}C${x + by} ${y} ${place[0] - by} ${place[1]} ${place[0] - 8} ${place[1]}`);
  }, [trace, placeOf, nameOf, strips, narrow, months]);

  /** Where the point was, on the scale as it is now: two points of the line say what the scale is. */
  useLayoutEffect(() => {
    const was = over.current!.querySelector<SVGGElement>(".was")!;
    const from = moved === undefined ? undefined : MONTHS[moved]!.revenue;
    const now = moved === undefined ? undefined : months[moved]!.revenue;
    const shown = asked === "sales" && from !== now;
    was.toggleAttribute("data-on", shown);
    if (!shown) return;
    const at = months.map((_, i) => placeOf(`months/${i}`));
    const other = months.findIndex((m) => m.revenue !== now);
    const [here, there] = [at[moved!], at[other]];
    if (!here || !there) return;
    const y = here[1] + ((there[1] - here[1]) * (from! - now!)) / (months[other]!.revenue - now!);
    was.querySelector("circle")!.setAttribute("transform", `translate(${here[0]} ${y})`);
    was.querySelector("path")!.setAttribute("d", `M${here[0]} ${y}V${here[1]}`);
    const up = now! > from!;
    const text = was.querySelector("text")!;
    text.textContent = `${up ? "+" : "−"}${money(Math.abs(now! - from!))}`;
    text.setAttribute("x", String(here[0] + (moved! > 3 ? -14 : 14)));
    text.setAttribute("y", String((y + here[1]) / 2 + 4));
    text.setAttribute("text-anchor", moved! > 3 ? "end" : "start");
  }, [months, moved, asked, placeOf, drawnFrom]);

  const change = useCallback(
    (row: number, revenue: number) => {
      setMonths((was) => (was[row]!.revenue === revenue ? was : was.map((m, i) => (i === row ? { ...m, revenue } : m))));
      setTrace(`months/${row}`);
      setMoved(row);
    },
    [],
  );

  /** The other way round: from what is under the pointer in the answer, to its value. */
  const find = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const id = (e.target as Element).closest?.("[data-prg-node]")?.getAttribute("data-prg-node");
    const part = parts.find((p) => TIES[asked][p] === id);
    if (!part) return setTrace((e.target as Element).closest?.(".prg-markdown") ? "words" : undefined);
    const mine = lines.filter((l) => l.part === part && l.key);
    if (mine.length === 1 || !Array.isArray((data[asked] as Record<string, JsonValue>)[part])) return setTrace(mine[0]!.key);
    const box = scene.current!.getBoundingClientRect();
    let [near, best] = [Infinity, mine[0]!.key];
    for (const { key } of mine) {
      const place = placeOf(key!);
      if (!place) continue;
      const far = asked === "sales" ? Math.abs(e.clientX - box.left - place[0]) : Math.abs(e.clientY - box.top - place[1]);
      if (far < near) [near, best] = [far, key];
    }
    setTrace(best);
  };

  return (
    <header className="hero">
      {bar}
      <h1>Turn AI responses into interfaces.</h1>
      <div className="pitch">
        <p className="lead">Your model writes the words. Your app has the data. Parergon is an open-source SDK for React and Angular that draws the charts, tables and cards, with every figure in them taken from your data.</p>
        <p className="go">
          <a className="button" href="docs/quick-start/">
            Get started
          </a>
          <a className="quiet" href="#own">
            Try your own data
          </a>
        </p>
      </div>
      <div
        className="scene"
        ref={scene}
        data-traced={trace !== undefined || undefined}
        onPointerLeave={() => setTrace(undefined)}
      >
        <canvas ref={canvas} aria-hidden="true" />
        <div className="asks" role="group" aria-label="Show an answer">
          {SHOWN.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === asked}
              onClick={() => {
                setTrace(undefined);
                setAsked(key);
              }}
            >
              {ANSWERS[key].question}
            </button>
          ))}
        </div>
        <div className="given">
          <section className="says" aria-label="Your model writes" onPointerEnter={(e) => e.pointerType === "mouse" && setTrace("words")} onPointerLeave={() => setTrace(undefined)}>
            <h2>
              Your model writes
              {wrong ? <span className="stale">No longer true</span> : null}
            </h2>
            <p key={asked}>{WORDS[asked]}</p>
          </section>
          <section className="sheet" aria-label="Your app has">
            <h2>
              Your app has
              {asked === "sales" ? <span className="pull">Drag any month</span> : null}
            </h2>
            <div className="json" key={asked}>
              {lines.map((line, i) => (
                <div key={i} data-part={line.part} data-key={line.key} data-on={(line.key !== undefined && trace === line.key) || undefined} onPointerEnter={line.key === undefined ? undefined : (e) => e.pointerType === "mouse" && setTrace(line.key)}>
                  {line.month === undefined ? (
                    coloured(line.text)
                  ) : (
                    <>
                      {coloured(line.text.slice(0, line.text.search(/\d+\},?$/)))}
                      <Amount value={months[line.month]!.revenue} row={line.month} onChange={change} onTrace={setTrace} />
                      {line.text.slice(line.text.search(/\},?$/))}
                    </>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
        <div className="answers" data-wrong={wrong || undefined} onPointerMove={find}>
          {SHOWN.map((id, i) =>
            id === asked || i < ready ? (
              <div key={id} data-answer={id} data-now={id === asked || undefined} inert={id !== asked} aria-hidden={id !== asked || undefined}>
                <Drawn id={id} data={drawnFrom[id]} />
              </div>
            ) : null,
          )}
        </div>
        <svg className="thread" ref={over} aria-hidden="true">
          <g className="was">
            <path />
            <circle r="5" />
            <text />
          </g>
          <path className="way" pathLength={1} />
          <circle className="ring" r="7" />
        </svg>
      </div>
      <p className="hint" role="status">
        {asked !== "sales" ? (
          "A sample answer, written ahead. Point at any part to see where it came from."
        ) : changed ? (
          <>
            {wrong ? "Now the model’s sentence is wrong, and the chart is still right. This page checks that one sentence; Parergon checks figures, not sentences." : "You changed the data, so the figures changed. The model’s sentence did not: it was written before."}{" "}
            <button type="button" className="quiet" onClick={() => (setMonths(MONTHS), setMoved(undefined), setTrace(undefined))}>
              Put it back
            </button>
          </>
        ) : (
          "Drag February above January, and see what happens to the sentence. A sample answer, written ahead."
        )}
      </p>
    </header>
  );
}
