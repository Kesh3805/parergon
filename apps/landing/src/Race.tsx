/** One answer played twice at one speed: once with every figure typed out by the model, once with the figures taken from the data. */
import { createEngineStore, ParergonMessage, registryFromCatalog, type DataDescriptor, type StreamEvent } from "@parergon/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ANSWERS } from "./asks";
import { registry } from "./Demo";
import { pretty } from "./format";
import { Typed } from "./Json";

const ID = "race";
const engine = registryFromCatalog(registry);
/** Characters a second, for both. */
const SPEED = 120;

/* The same sales, going back as far as asked. Each earlier year is a tenth smaller than the one after it. */
const YEAR = [471, 489, 522, 466, 452, 447, 458, 463, 440, 412, 398, 455];
const SPANS = { 6: "6 months", 24: "2 years", 60: "5 years" };
type Span = keyof typeof SPANS;
const { months: recent } = ANSWERS.sales.data;
/** Month `back` before June 2026. */
const monthAt = (back: number) => {
  const at = 2026 * 12 + 5 - back;
  const month = at % 12;
  const newest = back < 12 ? (recent.at(-1 - back)?.revenue ?? YEAR[(month + 9) % 12]! * 1000) : 0;
  return { month: `${Math.floor(at / 12)}-${String(month + 1).padStart(2, "0")}`, newest };
};
function salesFor(span: Span) {
  const months: { month: string; revenue: number }[] = [];
  for (let back = 0; back < span; back++) {
    const { month, newest } = monthAt(back);
    months.push({ month, revenue: back < 12 ? newest : Math.round((months[back - 12]!.revenue * 0.9) / 1000) * 1000 });
  }
  months.reverse();
  return { currency: "USD", total: months.reduce((sum, m) => sum + m.revenue, 0), months };
}

const money = (n: number) => `$${n.toLocaleString("en-US")}`;
const named = (month: string) => new Date(`${month}-01T00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

function answerFor(span: Span) {
  const data = salesFor(span);
  const words = span === 6 ? "Sales dipped in February, then grew every month to June." : "Sales dip every February. June 2026 was the best month so far.";
  const label = `Revenue, last ${SPANS[span]}`;
  const typed = `${words}\n\n${label}: **${money(data.total)}**\n\n| Month | Sales |\n|---|---|\n${data.months.map((m) => `| ${named(m.month)} | ${money(m.revenue)} |`).join("\n")}`;
  const says: DataDescriptor[] = [
    { path: "/total", kind: "metric", label, unit: "USD" },
    { path: "/months", kind: "series", label: "By month", unit: "USD", time: { field: "month", grain: "month" } },
  ];
  return { data, says, typed, drawn: words };
}
type Answer = ReturnType<typeof answerFor>;
type Lane = "typed" | "drawn";
const LANES: readonly Lane[] = ["typed", "drawn"];

type Part = { type: string; [key: string]: unknown };
/** Sends a side what it has not had yet, up to `seconds` into its answer. */
function player(answer: Answer, lane: Lane) {
  const store = createEngineStore({ registry: engine });
  const all = answer[lane];
  let seq = 0;
  let at = 0;
  const send = (part: Part) => store.dispatch([{ v: 1, messageId: ID, streamId: "page", seq: seq++, ...part } as unknown as StreamEvent]);
  send({ type: "message.start", data: answer.data });
  const play = (seconds: number) => {
    const to = Math.min(all.length, Math.floor(seconds * SPEED));
    if (to <= at) return;
    send({ type: "text.delta", partId: "words", delta: all.slice(at, to) });
    at = to;
    if (at === all.length) send({ type: "message.end" });
  };
  return { store, play };
}
const playersFor = (answer: Answer) => ({ typed: player(answer, "typed"), drawn: player(answer, "drawn") });
const secondsOf = (answer: Answer) => answer.typed.length / SPEED;

/** An answer already finished: what the page opens with, and all it shows without a script or with motion turned down. */
function finished(span: Span) {
  const answer = answerFor(span);
  const players = playersFor(answer);
  for (const lane of LANES) players[lane].play(Infinity);
  return { span, answer, players, turn: 0 };
}

export function Race() {
  const [run, setRun] = useState(() => finished(6));
  const [seconds, setSeconds] = useState(() => secondsOf(run.answer));
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const watch = useRef<IntersectionObserver>(undefined);
  const { answer } = run;
  const longest = secondsOf(answer);

  const play = (span: Span) => {
    clearInterval(timer.current);
    // Once the reader has pressed something, it no longer starts by itself.
    watch.current?.disconnect();
    const next = answerFor(span);
    const players = playersFor(next);
    const end = secondsOf(next);
    setRun((was) => ({ span, answer: next, players, turn: was.turn + 1 }));
    setSeconds(0);
    const began = performance.now();
    timer.current = setInterval(() => {
      const now = Math.min(end, (performance.now() - began) / 1000);
      for (const lane of LANES) players[lane].play(now);
      setSeconds(now);
      if (now === end) clearInterval(timer.current);
    }, 40);
  };
  const choose = (span: Span) => {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) return play(span);
    clearInterval(timer.current);
    const next = finished(span);
    setRun((was) => ({ ...next, turn: was.turn + 1 }));
    setSeconds(secondsOf(next.answer));
  };

  // The newest line stays in view while the answer is typed, as it would in a chat. A reader who scrolls up is left there.
  const typing = useRef<HTMLDivElement>(null);
  const follows = useRef(true);
  useEffect(() => {
    const el = typing.current!;
    if (seconds === 0) follows.current = true;
    if (seconds < longest && follows.current) el.scrollTop = el.scrollHeight;
  }, [seconds, longest]);

  // It plays once by itself, when it is first in view.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry!.isIntersecting) return;
        play(6);
      },
      { rootMargin: "0px 0px -35% 0px" },
    );
    watch.current = seen;
    seen.observe(box.current!);
    return () => {
      seen.disconnect();
      clearInterval(timer.current);
    };
  }, []);

  const side = (lane: Lane, name: string) => {
    const spent = Math.min(seconds, answer[lane].length / SPEED);
    return (
      <figure data-lane={lane}>
        <figcaption>
          {name}
          <span className="clock">
            <b>{Math.round(spent * SPEED).toLocaleString("en-US")} characters</b> <span>{spent.toFixed(1)} s</span>
          </span>
          <i aria-hidden="true" style={{ scale: `${spent / longest} 1` }} />
        </figcaption>
        <div className="live lane">
          <div
            {...(lane === "typed"
              ? { ref: typing, tabIndex: 0, role: "region", "aria-label": name, onWheel: () => void (follows.current = false), onTouchMove: () => void (follows.current = false), onKeyDown: () => void (follows.current = false) }
              : { tabIndex: 0, role: "region", "aria-label": name })}
          >
            <ParergonMessage key={run.turn} store={run.players[lane].store} messageId={ID} mode={lane === "drawn" ? "auto" : "markdown"} {...(lane === "drawn" ? { descriptors: answer.says } : {})} />
          </div>
        </div>
      </figure>
    );
  };

  return (
    <section className="race" aria-labelledby="race">
      <div className="words">
        <h2 id="race">Stop making your model retype your data</h2>
        <p>Your app already has the result. On one side the model types it all out again as a table. On the other it writes a sentence or two, and Parergon draws the figures straight from your data. Give it more data and see what grows.</p>
      </div>
      <div className="trades" role="group" aria-label="How much data">
        {Object.entries(SPANS).map(([key, name]) => (
          <button key={key} type="button" aria-pressed={Number(key) === run.span} onClick={() => choose(Number(key) as Span)}>
            {name}
          </button>
        ))}
      </div>
      <div className="pair" ref={box}>
        {side("typed", "Typed by the model")}
        {side("drawn", "Drawn by Parergon")}
      </div>
      <div className="after">
        <button type="button" className="button" onClick={() => play(run.span)}>
          Play again
        </button>
        <p>
          A simulation, not a speed test. Both answers were written ahead, both start once the data is in, and both play at {SPEED} characters a second. If your model also writes the layout, it writes more than this.
        </p>
      </div>
      <div className="steps">
        <details>
          <summary>See exactly what each side had</summary>
          <div className="pair">
            <Given title="The data, for both">
              <Typed text={pretty(answer.data, 48)} />
            </Given>
            <div>
              <Given title="What the model types">{answer.typed}</Given>
              <Given title="What it writes with Parergon">{answer.drawn}</Given>
            </div>
          </div>
        </details>
      </div>
    </section>
  );
}

function Given({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <figure>
      <figcaption>{title}</figcaption>
      <pre tabIndex={0} role="region" aria-label={title}>
        <code>{children}</code>
      </pre>
    </figure>
  );
}
