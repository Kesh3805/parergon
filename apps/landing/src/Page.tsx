import { defaultCatalog, ParergonMessage, ParergonProvider, type Diagnostic } from "@parergon/react";
import { brands } from "@parergon/react/brand";
import { Markdown } from "@parergon/react/markdown";
import { businessCatalog, packs, type PackName } from "@parergon/react/packs";
import { packExamples } from "@parergon/react/packs/examples";
import { useCallback, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { asInterface, asText, bill, first, forecast, forged, honest, JUNE, monthsWith, plans, POINTER, quarter, spoken } from "./answers";
import { changeTheme, useTheme } from "./theme";

const REPO = "https://github.com/Kesh3805/parergon";
const dollars = (n: number) => `$${n.toLocaleString("en-US")}`;
const share = (n: number) => `${((n - JUNE.low) / (JUNE.high - JUNE.low)) * 100}%`;

export function Page() {
  return (
    <ParergonProvider registry={registry} markdown={Markdown} theme={useTheme()} brand={brands.gallery}>
      <Hero />
      <main>
        <Twice />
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

/** One button: it shows the theme it would change to. */
function ThemeSwitch() {
  return (
    <button type="button" className="theme" aria-label="Dark theme" aria-pressed={useTheme() === "dark"} onClick={(e) => changeTheme(e.currentTarget)}>
      <svg className="sun" viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="3.6" />
        <path d="M10 1.8v1.8M10 16.4v1.8M1.8 10h1.8M16.4 10h1.8M4.2 4.2l1.3 1.3M14.5 14.5l1.3 1.3M15.8 4.2l-1.3 1.3M5.5 14.5l-1.3 1.3" />
      </svg>
      <svg className="moon" viewBox="0 0 20 20" aria-hidden="true">
        <path d="M17 11.9A7.3 7.3 0 0 1 8.1 3a7.3 7.3 0 1 0 8.9 8.9z" />
      </svg>
    </button>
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
        <a className="mid" href="studio/">
          Studio
        </a>
        <a className="far" href={REPO}>
          GitHub
        </a>
        <ThemeSwitch />
      </nav>
      <div className="pitch">
        <h1>AI answers, drawn as cards from your data.</h1>
        <p>Parergon is a React SDK for chat. The model chooses the charts, tables and controls, and points at your data for every figure. A figure it types itself is refused.</p>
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
        <p className="ask">How did revenue do in the first half?</p>
        {/* For a moment the answer is plain text, as it would be without Parergon; then it is drawn. */}
        <div className="becomes">
          <p className="was" aria-hidden="true">
            Revenue from January to June came to $2,747,000. It dipped in February to $398,000, then rose every month to $522,000 in June.
          </p>
          <ParergonMessage message={quarter} data={data} mode="planned" />
        </div>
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
            Drag it. The chart follows; the plan only says <code data-lit={moving || undefined}>{POINTER}</code>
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

/** One answer twice, side by side. */
function Twice() {
  return (
    <Section id="twice" title="The same answer, twice" intro={<p>Most answers arrive as a column of text with the figures buried in it. This is that answer, and the one Parergon draws from your data.</p>}>
      <div className="pair">
        <figure>
          <figcaption>Before</figcaption>
          <div className="as-text">
            <ParergonMessage message={asText} mode="markdown" />
          </div>
        </figure>
        <figure>
          <figcaption>After</figcaption>
          <div className="as-interface">
            <ParergonMessage message={asInterface} data={plans} mode="planned" />
          </div>
        </figure>
      </div>
    </Section>
  );
}

/** The check, done in front of the reader by the real engine. */
function Refusal() {
  const [pick, setPick] = useState<"points" | "types" | "says">("types");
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
      {/* On a phone the cards are one row that scrolls sideways, so it can be reached by keyboard there. */}
      <div className="wall" key={name} data-count={own.length} role="region" aria-label={`Cards for ${packs[name].label}`} tabIndex={0}>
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

/** Light colour for the example: strings, keys, JSX tags and a few words. Built as elements, so nothing is parsed as HTML. */
const TOKEN = /("[^"\n]*")|(<\/?[A-Z]\w*|(?<!=)\/?>)|\b(import|from|const|export)\b|(\w+)(?=:\s)|(\w+)(?==\{)/g;
const KINDS = ["str", "tag", "word", "key", "key"] as const;
function coloured(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of code.matchAll(TOKEN)) {
    const i = m.slice(1).findIndex((g) => g !== undefined);
    if (m.index > at) out.push(code.slice(at, m.index));
    out.push(
      <span key={m.index} className={`t-${KINDS[i]}`}>
        {m[0]}
      </span>,
    );
    at = m.index + m[0].length;
  }
  out.push(code.slice(at));
  return out;
}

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
      <div className="pair sample">
        <figure>
          <figcaption>The code</figcaption>
          <pre tabIndex={0} role="region" aria-label="Example code">
            <code>{coloured(CODE)}</code>
          </pre>
        </figure>
        <figure>
          <figcaption>What it draws</figcaption>
          <div className="live made">
            <ParergonMessage message={first.text} data={first.result} descriptors={first.descriptors} />
          </div>
        </figure>
      </div>
      <footer>
        <p className="motto">A parergon is the frame around a work.</p>
        <nav aria-label="Elsewhere">
          <a href="docs/">Docs</a>
          <a href="showcase/">Showcase</a>
          <a href="studio/">Studio</a>
          <a href={REPO}>GitHub</a>
        </nav>
        <span>Every company and figure here is made up, and this page calls no model.</span>
      </footer>
    </Section>
  );
}
