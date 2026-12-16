import { brands, defaultCatalog, ParergonMessage, ParergonProvider, type Diagnostic } from "@parergon/react";
import { Markdown } from "@parergon/react/markdown";
import { businessCatalog, packs, type PackName } from "@parergon/react/packs";
import { packExamples } from "@parergon/react/packs/examples";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { asInterface, asText, bill, first, forecast, forged, honest, JUNE, monthsWith, plans, POINTER, quarter, spoken } from "./answers";

const REPO = "https://github.com/Kesh3805/parergon";
const dollars = (n: number) => `$${n.toLocaleString("en-US")}`;
const share = (n: number) => `${((n - JUNE.low) / (JUNE.high - JUNE.low)) * 100}%`;

export function Page() {
  return (
    <ParergonProvider registry={registry} markdown={Markdown} theme="system" brand={brands.gallery}>
      <Hero />
      <main>
        <Lens />
        <Refusal />
        <Cards />
        <Start />
      </main>
    </ParergonProvider>
  );
}

function Mark() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path fillRule="evenodd" d="M6 0h8a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6zM6.5 4.5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2z" />
    </svg>
  );
}

const registry = { ...defaultCatalog, ...businessCatalog };

/** The claim, and an answer whose data the reader can change. */
function Hero() {
  const [june, setJune] = useState(JUNE.start);
  const [moving, setMoving] = useState(false);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const data = useMemo(() => ({ months: monthsWith(june) }), [june]);
  return (
    <header className="hero">
      <nav aria-label="Parergon">
        <a className="name" href="./" aria-current="page">
          <Mark /> Parergon
        </a>
        <a href="docs/">Docs</a>
        <a href="showcase/">Showcase</a>
        <a href="studio/">Studio</a>
        <a href={REPO}>GitHub</a>
      </nav>
      <div className="pitch">
        <h1>The model makes the frame. The numbers are yours.</h1>
        <p>Parergon is a React SDK that turns an AI answer into charts, tables and controls. The model chooses the parts and says where your data is. If it types a figure where your data belongs, the whole plan is refused and the reader keeps the text.</p>
        <p className="go">
          <a className="button" href="docs/quick-start/">
            Start with the docs
          </a>
          <a className="quiet" href="studio/">
            Open the Studio
          </a>
          <small>Open source and early. Not on npm yet.</small>
        </p>
      </div>
      <div className="work">
        <ParergonMessage message={quarter} data={data} mode="planned" />
        <label className="hand">
          <span>
            June, in your database <output>{dollars(june)}</output>
          </span>
          <input
            type="range"
            min={JUNE.low}
            max={JUNE.high}
            step={JUNE.step}
            value={june}
            aria-label="June revenue, in your database"
            aria-valuetext={dollars(june)}
            aria-describedby="hand-note"
            style={{ "--at": share(june) } as CSSProperties}
            onChange={(e) => {
              setJune(Number(e.target.value));
              setMoving(true);
              clearTimeout(rest.current);
              rest.current = setTimeout(() => setMoving(false), 1400);
            }}
          />
          <small id="hand-note">
            Drag it. The answer follows, and the model's plan never changes: it only says <code data-lit={moving || undefined}>{POINTER}</code>
          </small>
        </label>
      </div>
    </header>
  );
}

function Section({ id, title, intro, children }: { id: string; title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={id}>
      <div className="words">
        <h2 id={id}>{title}</h2>
        {intro}
      </div>
      {children}
    </section>
  );
}

/** One answer twice, in the same place. A glass shows the second through the first. */
function Lens() {
  const stage = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = stage.current!;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const goal = { x: 0, y: 0 };
    const at = { ...goal };
    let frame = 0;
    let moved = false;
    /** Near enough to the middle that the glass stays whole. */
    const aim = (x: number, y: number) => {
      const r = el.querySelector<HTMLElement>(".rim")!.offsetWidth / 2;
      const near = (n: number, size: number) => Math.max(Math.min(r * 0.8, size / 2), Math.min(size - Math.min(r * 0.8, size / 2), n));
      goal.x = near(x, el.clientWidth);
      goal.y = near(y, el.clientHeight);
    };
    const place = () => {
      el.style.setProperty("--moved", "1");
      el.style.setProperty("--x", `${at.x}px`);
      el.style.setProperty("--y", `${at.y}px`);
    };
    // Until someone moves it, it shows the answer: Team beside Starter.
    const start = () => {
      if (el.dataset["open"] !== undefined) return;
      const box = el.getBoundingClientRect();
      const [starter, team] = [...el.querySelectorAll(".as-interface .prg-bar")].map((bar) => bar.getBoundingClientRect());
      if (moved || !starter || !team) aim(at.x, at.y);
      else aim((starter.left + team.right) / 2 - box.left, team.top - box.top);
      Object.assign(at, goal);
      place();
    };
    const tick = () => {
      const dx = goal.x - at.x;
      const dy = goal.y - at.y;
      const done = still.matches || Math.abs(dx) + Math.abs(dy) < 0.4;
      at.x = done ? goal.x : at.x + dx * 0.22;
      at.y = done ? goal.y : at.y + dy * 0.22;
      place();
      frame = done ? 0 : requestAnimationFrame(tick);
    };
    const move = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      if (el.dataset["open"] !== undefined) return;
      moved = true;
      aim(e.clientX - box.left, e.clientY - box.top);
      frame ||= requestAnimationFrame(tick);
    };
    const sized = new ResizeObserver(start);
    sized.observe(el);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", move);
    return () => {
      cancelAnimationFrame(frame);
      sized.disconnect();
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerdown", move);
    };
  }, []);
  return (
    <Section id="lens" title="The same answer, twice" intro={
        <>
          <p>Most answers arrive as a column of text with the figures buried in it. Move the glass over this one.</p>
          <p className="go">
            <button type="button" className="button" onClick={() => setOpen(!open)}>
              {open ? "Back to the text" : "Show all of it"}
            </button>
          </p>
        </>
      }
    >
      <div className="stage" ref={stage} data-open={open || undefined}>
        <div className="as-text" inert={open}>
          <h3 className="sr">As text</h3>
          <ParergonMessage message={asText} mode="markdown" />
        </div>
        <div className="as-interface" inert={!open}>
          <h3 className="sr">As interface</h3>
          <ParergonMessage message={asInterface} data={plans} mode="planned" />
        </div>
        <span className="rim" aria-hidden="true" />
      </div>
    </Section>
  );
}

/** The check, done in front of the reader by the real engine. */
function Refusal() {
  const [pick, setPick] = useState<"points" | "types" | "says">("points");
  const typed = pick === "types";
  const [said, setSaid] = useState<string>();
  const now = { points: honest, types: forged, says: spoken }[pick];
  const heard = useCallback((d: Diagnostic) => {
    if (d.severity === "error") setSaid((had) => had ?? d.message);
  }, []);
  const choose = (next: typeof pick) => {
    setPick(next);
    setSaid(undefined);
  };
  return (
    <Section id="refusal" title="A made-up figure is refused" intro={<p>A plan is checked before any of it is drawn. Let the model type a figure into a card instead of pointing at yours, and the card is never drawn.</p>}>
      <div className="try">
        <div className="switch" role="group" aria-label="Where the figure comes from">
          <button type="button" aria-pressed={pick === "points"} onClick={() => choose("points")}>
            It points at your data
          </button>
          <button type="button" aria-pressed={typed} onClick={() => choose("types")}>
            It types its own
          </button>
          <button type="button" aria-pressed={pick === "says"} onClick={() => choose("says")}>
            It says it in a sentence
          </button>
        </div>
        <div className="pair" key={pick} data-pick={pick}>
          <figure>
            <figcaption>The model sends</figcaption>
            <pre tabIndex={0} role="region" aria-label="What the model sends" data-prose={pick === "says" || undefined}>
              <code>
                {now.sent[0]}
                <mark>{now.value}</mark>
                {now.sent[1]}
              </code>
            </pre>
          </figure>
          <figure>
            <figcaption>The reader sees</figcaption>
            <div className="framed">
              <ParergonMessage message={now.message} data={forecast} mode="planned" onDiagnostic={heard} />
            </div>
          </figure>
        </div>
        <p className="verdict" role="status">
          {pick === "says" ? (
            <>
              Not checked. Parergon checks the figures in charts, tables and cards. It does not check what a model writes in a sentence or a label. <a href="docs/security/">What it does and does not stop</a>
            </>
          ) : typed ? (
            <>
              Refused, because the plan typed <code>{forged.value}</code> itself. The reader keeps the sentence, and your app is told why: <code>{said ?? "checking"}</code>
            </>
          ) : (
            <>
              Accepted. The plan says <code>{'{"path":"/forecast"}'}</code> and your app has the number.
            </>
          )}
        </p>
      </div>
    </Section>
  );
}

const PACKS = Object.entries(packs) as [PackName, (typeof packs)[PackName]][];
const cardMessage = (type: string) => ({ id: `card-${type}`, status: "complete", parts: [{ type: "surface", id: "card", surface: { id: "card", revision: 0, rootId: "card", nodes: { card: { id: "card", ...packExamples[type]!.node } } } }] }) as never;
/** The same example, with a total that does not match its lines. */
const dataFor = (type: string) => (type === "Receipt" ? Object.fromEntries(Object.keys(packExamples[type]!.data as object).map((key) => [key, bill])) : packExamples[type]!.data);
const MESSAGES = Object.fromEntries(Object.keys(packExamples).map((type) => [type, cardMessage(type)]));

function Cards() {
  const [name, setName] = useState<PackName>("shop");
  const { own } = packs[name];
  return (
    <Section id="cards" title="Cards that know the trade" intro={<p>Give one an order, a flight or a set of readings. It finds the fields and does the sums. The receipt here was sent with a total $20 too high, and it says so.</p>}>
      <div className="trades" role="group" aria-label="Business">
        {PACKS.map(([id, pack]) => (
          <button key={id} type="button" aria-pressed={id === name} onClick={() => setName(id)}>
            {pack.label}
          </button>
        ))}
      </div>
      <div className="wall" key={name} data-count={own.length}>
        {own.map((type, i) => (
          <div key={type} style={{ "--i": i } as CSSProperties}>
            <ParergonMessage message={MESSAGES[type]!} data={dataFor(type)} mode="planned" />
          </div>
        ))}
      </div>
    </Section>
  );
}

const CODE = `import { ParergonMessage, ParergonProvider } from "@parergon/react";
import "@parergon/react/styles.css";

const text = "Revenue reached a new high.";
const result = { total: 2747000 };
const descriptors = [{
  path: "/total",
  kind: "metric",
  label: "Revenue",
  unit: "USD",
  provenance: { source: "Finance export", asOf: "2026-06-30" },
}];

export const Answer = () => (
  <ParergonProvider>
    <ParergonMessage
      message={text}
      data={result}
      descriptors={descriptors}
    />
  </ParergonProvider>
);`;

function Start() {
  return (
    <Section
      id="start"
      title="Put it in your chat"
      intro={
        <>
          <p>Give it the answer, your data, and a line that says what the data is. No model has to plan anything yet. Start there, and let it plan more later.</p>
          <p>It works with React 18 and 19, and what loads first is under 45&nbsp;KB of JavaScript, compressed, besides React. It is early, open source under Apache 2.0, and not on npm yet, so for now you run it from GitHub.</p>
          <p className="go">
            <a className="button" href={REPO}>
              Get it on GitHub
            </a>
            <a className="quiet" href="docs/quick-start/">
              Read the quick start
            </a>
          </p>
        </>
      }
    >
      <div className="sample">
        <pre tabIndex={0} role="region" aria-label="Example code">
          <code>{CODE}</code>
        </pre>
        <div className="made" role="group" aria-label="What the example shows">
          <ParergonMessage message={first.text} data={first.result} descriptors={first.descriptors} />
        </div>
      </div>
      <footer>
        <a href="docs/">Docs</a>
        <a href="showcase/">Showcase</a>
        <a href="studio/">Studio</a>
        <a href={REPO}>GitHub</a>
        <span>A parergon is the frame around a work. Every company and figure here is made up, and this page calls no model.</span>
      </footer>
    </Section>
  );
}
