import { ParergonMessage, ParergonProvider, type Diagnostic } from "@parergon/react";
import { brands } from "@parergon/react/brand";
import { Markdown } from "@parergon/react/markdown";
import { packs, type PackName } from "@parergon/react/packs";
import { packExamples } from "@parergon/react/packs/examples";
import { useCallback, useState, type CSSProperties, type ReactNode } from "react";
import { bill, forecast, forged, honest, spoken } from "./answers";
import { Demo, FollowUp, registry } from "./Demo";
import { ANSWERS } from "./asks";
import { coloured, Json, pretty } from "./Json";
import { choiceFor, RESULTS, type Result } from "./picks";
import { changeTheme, useTheme } from "./theme";

const REPO = "https://github.com/Kesh3805/parergon";

export function Page() {
  return (
    <ParergonProvider registry={registry} markdown={Markdown} theme={useTheme()} brand={brands.gallery}>
      <Hero />
      <main>
        <Picks />
        <Start />
        <Section id="follow" title="Follow-ups update the answer" intro={<p>Pick a region, then ask for more. A follow-up sends only what changes, so your region stays picked. The answers on this page were written ahead: it calls no model.</p>}>
          <FollowUp />
        </Section>
        <Refusal />
        <Cards />
      </main>
      <Foot />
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

/** What it is, and four answers to see it with. */
function Hero() {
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
        <h1>Turn AI responses into interfaces.</h1>
        <p>Parergon is an open-source React SDK. It draws AI answers as interactive charts, tables, cards and forms while they stream. It can pick the layout from your data, or your model can write it.</p>
        <p className="go">
          <a className="button" href="docs/quick-start/">
            Get started
          </a>
          <a className="quiet" href={REPO}>
            View on GitHub
          </a>
        </p>
      </div>
      <Demo />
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

/** Automatic mode, and its reasons: the engine picks from the shape of the data, with no model. */
function Picks() {
  const [result, setResult] = useState<Result>("months");
  const { data, says } = RESULTS[result];
  const { drawn, why } = choiceFor(result);
  return (
    <Section id="picks" title="It picks the layout from your data" intro={<p>Describe a result once and Parergon decides how to show it. This needs no second call to a model. When you want more control, let your model plan the layout instead.</p>}>
      <div className="trades" role="group" aria-label="The result your app has">
        {(Object.keys(RESULTS) as Result[]).map((key) => (
          <button key={key} type="button" aria-pressed={key === result} onClick={() => setResult(key)}>
            {RESULTS[key].label}
          </button>
        ))}
      </div>
      <div className="pair">
        <figure>
          <figcaption>Your data, and what it is</figcaption>
          <Json label="The data and its description" value={{ data, describe: says }} />
        </figure>
        <figure>
          <figcaption>
            <div role="status">
              It draws {drawn}
              <small>{why}</small>
            </div>
          </figcaption>
          <div className="live" key={result}>
            <ParergonMessage message={{ id: result, status: "complete", parts: [] }} data={data} descriptors={[says]} mode="auto" />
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
    <Section id="refusal" title="Figures come from your data" intro={<p>In a chart, a table or a card, the model points at your data and never types the number. If it types one anyway, that part is not drawn.</p>}>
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
    <Section id="cards" title="Components for real products" intro={<p>Charts, tables and forms are built in, and so are cards for common records. Give one an order or a flight and it finds the fields. This receipt was sent with a total $20 too high, and it says so. You can swap any of them for your own.</p>}>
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

/** The first screen's sales answer, as an app would write it. Made from what is drawn there, so the two cannot differ. */
const { words, says, data } = ANSWERS.sales;
const js = (value: unknown) => pretty(value, 66).replace(/"(\w+)": /g, "$1: ");
const CODE = `import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { brands } from "@parergon/react/brand";
import "@parergon/react/styles.css";

const descriptors = ${js(says)};

// Pass what your model said, and what your query returned.
export const Answer = ({ text, result }) => (
  <ParergonProvider brand={brands.gallery}>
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
      title="This is all the code"
      intro={
        <>
          <p>It draws the sales answer from the top of this page. Your model writes the sentence, your app passes the data, and no layout is written by anyone.</p>
          <p>It takes messages from the AI SDK, and parts of AG-UI and A2UI. It works with React 18 and 19 and its first load is under 45&nbsp;KB of compressed JavaScript, besides React. It is early and not on npm yet, so for now you run it from GitHub.</p>
          <p className="go">
            <a className="button" href="docs/quick-start/">
              Read the quick start
            </a>
            <a className="quiet" href="docs/automatic/">
              What it chooses, and why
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
            <ParergonMessage message={words} data={data} descriptors={says} />
          </div>
        </figure>
      </div>
    </Section>
  );
}

function Foot() {
  return (
    <footer>
      <p className="motto">A parergon is the frame around a work.</p>
      <p className="go">
        <a className="button" href="docs/quick-start/">
          Get started
        </a>
      </p>
      <nav aria-label="Elsewhere">
        <a href="docs/">Docs</a>
        <a href="showcase/">Showcase</a>
        <a href="studio/">Studio</a>
        <a href={REPO}>GitHub</a>
      </nav>
      <span>Every company and figure here is made up. The answers were written ahead, and this page calls no model.</span>
    </footer>
  );
}
