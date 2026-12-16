import { brands, defaultCatalog, ParergonMessage, ParergonProvider, type Diagnostic } from "@parergon/react";
import { Markdown } from "@parergon/react/markdown";
import { businessCatalog, packs, type PackName } from "@parergon/react/packs";
import { packExamples } from "@parergon/react/packs/examples";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Ring } from "../../studio/src/ring";
import { asInterface, asText, forecast, forged, honest, JUNE, monthsWith, PLAN, plans, POINTER, quarter } from "./answers";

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

function useMatch(query: string) {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const media = matchMedia(query);
    const on = () => setMatch(media.matches);
    on();
    media.addEventListener("change", on);
    return () => media.removeEventListener("change", on);
  }, [query]);
  return match;
}

function Mark() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path fillRule="evenodd" d="M6 0h8a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6zM6.5 4.5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2z" />
    </svg>
  );
}

const registry = { ...defaultCatalog, ...businessCatalog };

/** The whole first screen is the work, and the plan for the answer in it is the frame. */
function Hero() {
  const [june, setJune] = useState(JUNE.start);
  const [moving, setMoving] = useState(false);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const data = useMemo(() => ({ months: monthsWith(june) }), [june]);
  const narrow = useMatch("(max-width: 720px)");
  return (
    <header className="hero">
      <Ring text={PLAN} wrote={1} set={1} lit={moving ? POINTER : undefined} band={narrow ? 19 : 26} size={narrow ? 9.5 : 12} radius={narrow ? 34 : 52} duration={1900} />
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
        <p>Parergon is a React SDK that turns an AI answer into charts, tables and controls. The model chooses the parts and says where your data is. If it types a figure where your data belongs, that part is refused.</p>
        <p className="go">
          <a className="button" href="docs/quick-start/">
            Start with the docs
          </a>
          <a className="quiet" href="studio/">
            Open the Studio
          </a>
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
          <small id="hand-note">Drag it. The text around this page is the plan the model sent, and not one character of it changes: it only says where the number is.</small>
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
    const goal = { x: 0.66, y: 0.42 };
    const at = { ...goal };
    let frame = 0;
    const place = () => {
      el.style.setProperty("--x", `${at.x * el.clientWidth}px`);
      el.style.setProperty("--y", `${at.y * el.clientHeight}px`);
    };
    const tick = () => {
      const dx = goal.x - at.x;
      const dy = goal.y - at.y;
      const done = still.matches || Math.abs(dx) + Math.abs(dy) < 0.0005;
      at.x = done ? goal.x : at.x + dx * 0.22;
      at.y = done ? goal.y : at.y + dy * 0.22;
      place();
      frame = done ? 0 : requestAnimationFrame(tick);
    };
    const move = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      goal.x = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
      goal.y = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
      frame ||= requestAnimationFrame(tick);
    };
    const sized = new ResizeObserver(place);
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
        <div className="as-text">
          <h3 className="sr">As text</h3>
          <ParergonMessage message={asText} mode="markdown" />
        </div>
        <div className="as-interface">
          <h3 className="sr">As interface</h3>
          <ParergonMessage message={asInterface} data={plans} mode="planned" />
        </div>
        <span className="rim" aria-hidden="true" />
      </div>
    </Section>
  );
}

const ALL = [[0, 1]] as const;

/** The check, done in front of the reader by the real engine. */
function Refusal() {
  const [typed, setTyped] = useState(false);
  const [said, setSaid] = useState<string>();
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const now = typed ? forged : honest;
  const heard = useCallback((d: Diagnostic) => {
    if (d.severity === "error") setSaid((had) => had ?? d.message);
  }, []);
  const choose = (next: boolean) => {
    setTyped(next);
    setSaid(undefined);
  };
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => entry?.isIntersecting && setSeen(true), { threshold: 0.35 });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <Section id="refusal" title="A made-up figure is refused" intro={<p>A plan is checked before any of it is drawn. Let the model type a figure instead of pointing at yours, and its frame never sets.</p>}>
      <div className="try">
        <div className="switch" role="group" aria-label="Where the figure comes from">
          <button type="button" aria-pressed={!typed} onClick={() => choose(false)}>
            It points at your data
          </button>
          <button type="button" aria-pressed={typed} onClick={() => choose(true)}>
            It types its own
          </button>
        </div>
        <div className="framed" ref={box} key={String(typed)}>
          <Ring text={now.plan} wrote={seen ? 1 : 0} set={seen && !typed ? 1 : 0} refused={typed ? ALL : undefined} band={24} size={12} radius={46} duration={1100} />
          <ParergonMessage message={now.message} data={forecast} mode="planned" onDiagnostic={heard} />
        </div>
        <p className="verdict" role="status">
          {typed ? (
            <>
              Refused. The reader keeps the sentence, and your app is told why: <code>{said ?? "checking"}</code>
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
const MESSAGES = Object.fromEntries(Object.keys(packExamples).map((type) => [type, cardMessage(type)]));

function Cards() {
  const [name, setName] = useState<PackName>("travel");
  const { own } = packs[name];
  return (
    <Section id="cards" title="Cards that know the trade" intro={<p>Give one an order, a flight or a set of readings. It finds the fields, does the sums, and says so when they do not add up. Pick a business.</p>}>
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
            <ParergonMessage message={MESSAGES[type]!} data={packExamples[type]!.data} mode="planned" />
          </div>
        ))}
      </div>
    </Section>
  );
}

const CODE = `import { ParergonMessage, ParergonProvider } from "@parergon/react";
import "@parergon/react/styles.css";

export const Answer = ({ message, data }) => (
  <ParergonProvider>
    <ParergonMessage message={message} data={data} />
  </ParergonProvider>
);`;

function Start() {
  return (
    <Section
      id="start"
      title="Put it in your chat"
      intro={
        <>
          <p>Give it the answer and your data. With plain text it is a Markdown renderer, so you can start there and let the model plan more later.</p>
          <p>It works with React 18 and 19, and what loads first is under 45&nbsp;KB. It is early, open source under Apache 2.0, and not on npm yet, so for now you run it from GitHub.</p>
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
      <pre tabIndex={0} role="region" aria-label="Example code">
        <code>{CODE}</code>
      </pre>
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
