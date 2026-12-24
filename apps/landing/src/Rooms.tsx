/** The sections with cloth in them, below the first screen. */
import { ParergonMessage, ParergonProvider, type DataDescriptor, type Diagnostic, type JsonValue, type NormalizedMessageInput } from "@parergon/react";
import { brands } from "@parergon/react/brand";
import { Markdown } from "@parergon/react/markdown";
import { packExamples } from "@parergon/react/packs/examples";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { bill, forecast, forged, honest, spoken } from "./answers";
import { ANSWERS } from "./asks";
import type { Strip } from "./cloth";
import { registry } from "./Demo";
import { pretty } from "./format";
import { coloured } from "./Json";
import { useTheme } from "./theme";
import { useCloth, useNarrow } from "./useCloth";

type Rect = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number; readonly width: number; readonly height: number };

/** Ribbons between things in a box. `lay` is asked where they go when it changes, and when the box does. The first time, they wait to be seen. */
function useRibbons(box: RefObject<HTMLElement | null>, canvas: RefObject<HTMLCanvasElement | null>, lay: (at: (el: string) => Rect, whole: Rect) => readonly Strip[], down = false) {
  const cloth = useCloth(canvas);
  const begun = useRef(false);
  const place = useCallback(
    (how: "unroll" | "move" | "jump") => {
      const root = box.current!;
      const whole = root.getBoundingClientRect();
      const at = (el: string): Rect => {
        const r = root.querySelector(el)!.getBoundingClientRect();
        return { left: r.left - whole.left, right: r.right - whole.left, top: r.top - whole.top, bottom: r.bottom - whole.top, width: r.width, height: r.height };
      };
      cloth.current!.down = down;
      cloth.current!.size(whole.width, whole.height);
      cloth.current!.set(lay(at, whole), how, 110);
    },
    [box, cloth, lay, down],
  );
  useLayoutEffect(() => {
    if (begun.current) place("move");
  }, [place]);
  useEffect(() => {
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry!.isIntersecting) return;
        seen.disconnect();
        if (!begun.current) place("unroll");
        begun.current = true;
      },
      { rootMargin: "0px 0px -18% 0px" },
    );
    seen.observe(box.current!);
    const sized = new ResizeObserver(() => begun.current && place("jump"));
    sized.observe(box.current!);
    return () => (seen.disconnect(), sized.disconnect());
  }, [place, box]);
  return {
    onPointerMove: (e: React.PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = canvas.current!.getBoundingClientRect();
      cloth.current?.touch(e.clientX - r.left, e.clientY - r.top, e.timeStamp);
    },
    onPointerLeave: () => cloth.current?.leave(),
  };
}

function Choices<K extends string | number>({ label, of, now, onPick }: { readonly label: string; readonly of: readonly (readonly [K, string])[]; readonly now: K; readonly onPick: (key: K) => void }) {
  return (
    <div className="switch" role="group" aria-label={label}>
      {of.map(([key, name]) => (
        <button key={key} type="button" aria-pressed={key === now} onClick={() => onPick(key)}>
          {name}
        </button>
      ))}
    </div>
  );
}

/* How much the model writes ------------------------------------------------------------------ */

const { months } = ANSWERS.sales.data as { months: { month: string; revenue: number }[] };
const YEAR = [471, 489, 522, 466, 452, 447, 458, 463, 440, 412, 398, 455];
const SPANS = [
  [6, "6 months"],
  [24, "2 years"],
  [60, "5 years"],
] as const;
type Span = (typeof SPANS)[number][0];
const money = (n: number) => `$${n.toLocaleString("en-US")}`;
const named = (month: string) => new Date(`${month}-01T00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

/** The same months as the first screen, and more before them, each year a tenth smaller. */
function bothFor(span: Span) {
  const list: { month: string; revenue: number }[] = [];
  for (let back = 0; back < span; back++) {
    const at = 2026 * 12 + 5 - back;
    const m = at % 12;
    list.push({ month: `${Math.floor(at / 12)}-${String(m + 1).padStart(2, "0")}`, revenue: back < 12 ? (months.at(-1 - back)?.revenue ?? YEAR[(m + 9) % 12]! * 1000) : Math.round((list[back - 12]!.revenue * 0.9) / 1000) * 1000 });
  }
  list.reverse();
  const data = { total: list.reduce((sum, m) => sum + m.revenue, 0), months: list };
  const label = `Revenue, last ${SPANS.find(([key]) => key === span)![1]}`;
  const words = span === 6 ? "Sales dipped in February, then grew every month to June." : "Sales dip every February. June 2026 was the best month so far.";
  const says: DataDescriptor[] = [
    { path: "/total", kind: "metric", label, unit: "USD" },
    { path: "/months", kind: "series", label: "By month", unit: "USD", time: { field: "month", grain: "month" } },
  ];
  return { data: data as unknown as JsonValue, words, says, typed: `${words}\n\n${label}: **${money(data.total)}**\n\n| Month | Sales |\n|---|---|\n${list.map((m) => `| ${named(m.month)} | ${money(m.revenue)} |`).join("\n")}` };
}
const BOTH = Object.fromEntries(SPANS.map(([key]) => [key, bothFor(key)])) as Record<Span, ReturnType<typeof bothFor>>;
const MOST = BOTH[60].typed.length;

/** A figure that runs to its new value, in step with the ribbon. */
function Count({ value }: { readonly value: number }) {
  const el = useRef<HTMLElement>(null);
  const was = useRef(value);
  useEffect(() => {
    const from = was.current;
    was.current = value;
    if (from === value || matchMedia("(prefers-reduced-motion: reduce)").matches) return void (el.current!.textContent = value.toLocaleString("en-US"));
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, now - start) / 520);
      el.current!.textContent = Math.round(from + (value - from) * (1 - (1 - t) ** 4)).toLocaleString("en-US");
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <b ref={el}>{was.current.toLocaleString("en-US")}</b>;
}

export function Lanes() {
  const [span, setSpan] = useState<Span>(24);
  const both = BOTH[span];
  const narrow = useNarrow();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lanes = [
    { id: "typed", name: "Without Parergon", size: both.typed.length },
    { id: "drawn", name: "With Parergon", size: both.words.length },
  ];
  const lay = useCallback(
    (at: (el: string) => Rect) =>
      lanes.map(({ id, size }): Strip => {
        const r = at(`[data-lane="${id}"] .run`);
        // A character is as thick in one as in the other. The longest answer fills the space.
        const wide = Math.max(2, (size / MOST) * (narrow ? 110 : 220));
        const y = r.top + r.height / 2;
        return { key: id, tone: "typed", a: [r.left - 30, y, wide], b: [r.right + 30, y, wide], turn: 0, pinch: 0, drift: narrow ? 8 : 20 };
      }),
    [span, narrow],
  );
  const over = useRibbons(box, canvas, lay);
  return (
    <section className="lanes" aria-labelledby="less">
      <div className="top">
        <h2 id="less">Stop making your model retype your data</h2>
        <div>
          <p className="lead">Your app already has the result. Each ribbon is as wide as what the model has to write. Give it more data and see which one grows.</p>
          <Choices label="How much data" of={SPANS} now={span} onPick={setSpan} />
        </div>
      </div>
      <div className="flows" ref={box} {...over}>
        <canvas ref={canvas} aria-hidden="true" />
        {lanes.map(({ id, name, size }) => (
          <div className="flow" key={id} data-lane={id}>
            <p className="count">
              <span>{name}</span>
              <Count value={size} />
              <span>characters written by the model</span>
            </p>
            <div className="run" />
            <div className="ends" tabIndex={0} role="region" aria-label={`The answer ${name.toLowerCase()}`}>
              <ParergonMessage key={span} message={id === "drawn" ? both.words : both.typed} mode={id === "drawn" ? "auto" : "markdown"} data={both.data} {...(id === "drawn" ? { descriptors: both.says } : {})} />
            </div>
          </div>
        ))}
      </div>
      <p className="hint">A simulation, not a speed test. Both answers were written ahead. If your model also writes the layout, it writes more than this.</p>
    </section>
  );
}

/* Records as cards ----------------------------------------------------------------------------- */

const HALL = [
  ["Receipt", "Poll"],
  ["Flight", "Quote"],
  ["Forecast", "Uptime"],
] as const;
/** The receipt was sent with a total that its lines do not add up to. */
const dataOf = (type: string) => (type === "Receipt" ? Object.fromEntries(Object.keys(packExamples[type]!.data as object).map((key) => [key, bill])) : packExamples[type]!.data) as JsonValue;
const pieces = Object.fromEntries(
  HALL.flat().map((type) => [
    type,
    {
      data: dataOf(type),
      message: { id: type, status: "complete", parts: [{ type: "surface", id: "card", surface: { id: "card", revision: 0, rootId: "card", nodes: { card: { id: "card", ...packExamples[type]!.node } } } }] } as unknown as NormalizedMessageInput,
    },
  ]),
);

const Piece = memo(function Piece({ type }: { readonly type: string }) {
  const [open, setOpen] = useState(false);
  const { data, message } = pieces[type]!;
  const json = useMemo(() => coloured(pretty(Object.values(data as object)[0], 38)), [data]);
  return (
    <article className="piece" data-open={open || undefined} aria-label={type}>
      <div className="face">
        <div className="drawn" inert={open}>
          <ParergonMessage message={message} data={data} mode="planned" />
        </div>
        <pre inert={!open} tabIndex={0} role="region" aria-label={`The data of the ${type.toLowerCase()}`}>
          <code>{json}</code>
        </pre>
      </div>
      <button type="button" className="flip" aria-pressed={open} onClick={() => setOpen(!open)}>
        {open ? "Show the card" : "Show the data"}
      </button>
    </article>
  );
});

/** One sheet of cloth behind everything in it, lit from where the pointer is. */
export function Hall() {
  const box = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lay = useCallback((_: unknown, { width, height }: Rect): Strip[] => [{ key: "sheet", tone: "sheet", a: [-60, height / 2, height * 1.12], b: [width + 60, height / 2, height * 1.12], turn: 0, pinch: 0 }], []);
  const over = useRibbons(box, canvas, lay);
  return (
    <section className="hall" aria-labelledby="cards" ref={box} {...over}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="inside">
        <div className="top">
          <h2 id="cards">Cards for the records your app already has</h2>
          <div>
            <p className="lead">Give one a flight or an order and it finds the fields. This receipt was sent with a total $20 too high, and it says so. Swap any card for your own.</p>
            <a className="quiet" href="showcase/">
              See every component
            </a>
          </div>
        </div>
        {/* On a phone the cards are one row that scrolls sideways, so it can be reached by keyboard there. */}
        <div className="wall" role="region" aria-label="Cards" tabIndex={0}>
          {HALL.map((types) => (
            <div key={types[0]}>
              {types.map((type) => (
                <Piece key={type} type={type} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* A figure with nothing behind it --------------------------------------------------------------- */

const WAYS = [
  ["points", "It points at your data"],
  ["types", "It types its own"],
  ["says", "It says it in a sentence"],
] as const;
type Way = (typeof WAYS)[number][0];

export function Cut() {
  const [pick, setPick] = useState<Way>("types");
  const [said, setSaid] = useState<string>();
  const now = { points: honest, types: forged, says: spoken }[pick];
  const heard = useCallback((d: Diagnostic) => {
    if (d.severity === "error") setSaid((had) => had ?? d.message);
  }, []);
  const narrow = useNarrow();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lay = useCallback(
    (at: (el: string) => Rect): Strip[] => {
      const [plan, have, out] = [at(".plan"), at(".have"), at(".framed")];
      const from = pick === "points" ? have : plan;
      const mark = at("mark");
      const tone = pick === "points" ? "data" : "typed";
      // Typed: it leaves the page and ends in the air. Pointed at, or only said: it arrives.
      const cut = pick === "types";
      const wide = pick === "points" ? 58 : 44;
      if (narrow) return [{ key: "one", tone, a: [from.bottom - 30, from.left + from.width / 2, wide], b: [cut ? out.top + 40 : out.top + 30, out.left + out.width / 2 + (cut ? 40 : 0), wide], turn: cut ? 2 : 1, pinch: 0.1, reach: cut ? 0.9 : 1, loose: cut }];
      return [
        {
          key: "one",
          tone,
          a: [from.right - 34, pick === "points" ? have.top + have.height / 2 : mark.top + mark.height / 2, wide],
          b: [out.left + 26, out.top + out.height / 2 + (cut ? 60 : 0), pick === "points" ? Math.min(120, out.height * 0.6) : wide],
          turn: 2,
          pinch: 0.12,
          drift: cut ? 16 : 6,
          reach: cut ? 0.86 : 1,
          loose: cut,
        },
      ];
    },
    [pick, narrow],
  );
  const over = useRibbons(box, canvas, lay, narrow);
  return (
    <section className="cut" aria-labelledby="refusal">
      <div className="top">
        <h2 id="refusal">Figures come from your data</h2>
        <div>
          <p className="lead">In a chart, a table or a card, the model points at your data and never types the number. If it types one anyway, that part is not drawn.</p>
          <Choices
            label="Where the figure comes from"
            of={WAYS}
            now={pick}
            onPick={(next) => {
              setPick(next);
              setSaid(undefined);
            }}
          />
        </div>
      </div>
      <div className="stage" ref={box} {...over} data-pick={pick}>
        <canvas ref={canvas} aria-hidden="true" />
        <div className="plans">
          <figure className="plan">
            <figcaption>The model sends</figcaption>
            <pre tabIndex={0} role="region" aria-label="What the model sends" data-prose={pick === "says" || undefined}>
              <code>
                {now.sent[0]}
                <mark>{now.value}</mark>
                {now.sent[1]}
              </code>
            </pre>
          </figure>
          <figure className="have">
            <figcaption>Your app has</figcaption>
            <pre>
              <code>{pretty(forecast, 40)}</code>
            </pre>
          </figure>
        </div>
        <figure className="seen">
          <figcaption>The reader sees</figcaption>
          <div className="framed" key={pick}>
            <ParergonMessage message={now.message} data={forecast} mode="planned" onDiagnostic={heard} />
          </div>
        </figure>
      </div>
      <p className="verdict" role="status">
        {pick === "says" ? (
          <>
            Not checked. Parergon checks the figures in charts, tables and cards. It does not check what a model writes in a sentence or a label. <a href="docs/security/">What it does and does not stop</a>
          </>
        ) : pick === "types" ? (
          <>
            Refused, because the plan typed <code>{forged.value}</code> itself. The reader keeps the sentence, and your app is told why: <code>{said ?? "checking"}</code>
          </>
        ) : (
          <>
            Accepted. The plan says <code>{'{"path":"/forecast"}'}</code> and your app has the number.
          </>
        )}
      </p>
    </section>
  );
}

/* In the app's own brand ----------------------------------------------------------------------- */

const GROUNDS = { harbor: ["#0b6e6e", "#063f41"], ember: ["#b23c17", "#6b1f08"], graphite: ["#3a3d40", "#141617"], gallery: ["#7c1023", "#4a0813"] } as const;
type BrandName = keyof typeof GROUNDS;
const BRANDS = (Object.keys(GROUNDS) as BrandName[]).map((key) => [key, brands[key].name] as const);
const { trip } = ANSWERS;
const TRIP = { id: "yours", status: "complete", parts: [{ type: "surface", id: "plan", surface: { id: "plan", revision: 0, rootId: "root", nodes: trip.nodes } }] } as unknown as NormalizedMessageInput;

export function Yours() {
  const [name, setName] = useState<BrandName>("harbor");
  return (
    <section className="yours" aria-labelledby="yours" style={{ "--g0": GROUNDS[name][0], "--g1": GROUNDS[name][1] } as CSSProperties}>
      <div>
        <h2 id="yours">It looks like your app, not like ours</h2>
        <p className="lead">One brand object sets the type, the corners and the colours of every answer. Swap any component for your own.</p>
        <Choices label="Brand" of={BRANDS} now={name} onPick={setName} />
      </div>
      <div className="wearing">
        <ParergonProvider registry={registry} markdown={Markdown} theme={useTheme()} brand={brands[name]}>
          <ParergonMessage message={TRIP} data={trip.data} mode="planned" />
        </ParergonProvider>
      </div>
    </section>
  );
}
