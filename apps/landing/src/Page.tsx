import { ParergonMessage, ParergonProvider, type Diagnostic, type JsonValue } from "@parergon/react";
import { brands } from "@parergon/react/brand";
import { Markdown } from "@parergon/react/markdown";
import { packs, type PackName } from "@parergon/react/packs";
import { describeData, type Fixes } from "@parergon/react/describe";
import { packExamples } from "@parergon/react/packs/examples";
import { memo, startTransition, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { bill, forecast, forged, honest, spoken } from "./answers";
import { changed, Corrections, PartRow, Units } from "./Correct";
import { Demo, FollowUp, registry } from "./Demo";
import { ANSWERS } from "./asks";
import { format, pretty } from "./format";
import { Code, Copy, Json, Typed } from "./Json";
import { HIDDEN, MAX_TEXT, readText, SAMPLES, type Reading, type Sample } from "./own";
import { Race } from "./Race";
import { changeTheme, useTheme } from "./theme";

const REPO = "https://github.com/Kesh3805/parergon";

export function Page() {
  return (
    <ParergonProvider registry={registry} markdown={Markdown} theme={useTheme()} brand={brands.gallery}>
      <Hero />
      <main>
        <Race />
        <Own />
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

/** A ribbon folded once into a P. The same drawing as docs/assets/logo.svg. */
function Mark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M3.13 9.13C8.34 8.09 13.12 1.72 23.54 1.72C28.81 1.72 32 4.54 32 9.2C32 16.18 25.38 21.09 17.16 21.21C14.1 21.26 12.26 21.58 11.77 23.54C10.85 27.59 8.7 30.28 4.9 30.28C1.96 30.28 0 28.57 0 25.87C0 19.49 6.5 17.16 13.98 13.27C14.57 12.96 15.03 13.36 14.79 13.88L14.26 14.98C13.71 16.13 14.16 16.85 15.33 17.12C16.8 17.46 18.39 17.62 19.98 17.59C23.3 17.54 25.13 16.18 25.13 13.98C25.13 11.16 22.19 9.56 18.15 10.3C13.12 11.22 9.56 14.47 4.29 16C3.49 16.23 3.13 15.88 3.19 15.14C3.3 13.61 3.13 12.08 2.73 10.42C2.56 9.69 2.64 9.23 3.13 9.13Z" />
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
        <p>Interactive answers like ChatGPT’s, inside your own app, with your own components. Parergon is an open-source React SDK that draws charts, tables, cards and forms while the answer streams.</p>
        <p className="go">
          <a className="button" href="docs/quick-start/">
            Get started
          </a>
          <a className="quiet" href="#own">
            Try your own data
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

const ONE = `import { ParergonMessage } from "@parergon/react";
import { describeData } from "@parergon/react/describe";

<ParergonMessage
  message={text}
  data={result}
  descriptors={describeData(result)}
/>`;

/** The call for the data in the box: nested rows opened up first, and the reader's corrections in it. */
function codeFor(tidied: boolean | undefined, fixes: Fixes): string {
  const fixed = Object.keys(fixes).length > 0;
  const before = [
    ...(tidied ? ["// Values inside each row become columns of their own.\nconst { data } = tidy(result);"] : []),
    ...(fixed ? [`// What the data does not say. Checked again for each result.\nconst fixes = ${pretty(fixes, 60)};`] : []),
  ];
  let code = before.length ? ONE.replace("<ParergonMessage", `${before.join("\n\n")}\n\n<ParergonMessage`) : ONE;
  if (tidied) code = code.replace("{ describeData }", "{ describeData, tidy }").replace("data={result}", "data={data}").replace("describeData(result)", "describeData(data)");
  return fixed ? code.replace(/describeData\((\w+)\)/, "describeData($1, fixes)") : code;
}
const NO_FIXES: Fixes = {};

const OWN = { preview: "Preview", says: "Descriptors", code: "Code" };

/** Longer than this, the text is not coloured, and is read after a pause in the typing. */
const LONG = 20_000;
/** As wide as a sample is laid out when there is room. */
const ROOM = 44;

interface Typing {
  readonly text: string;
  readonly sample?: Sample;
  /** Counts what a button put in the box. Each is drawn afresh; typing changes what is there. */
  readonly turn: number;
}

/** `value` once it has stopped changing for a moment. */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => startTransition(() => setSettled(value)), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/** How many characters fit across the box, with one kept for the comma after a row. */
function roomIn(box: HTMLTextAreaElement | null): number {
  if (!box) return ROOM;
  const { paddingLeft, paddingRight, fontSize } = getComputedStyle(box);
  return Math.max(20, Math.min(ROOM, Math.floor((box.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight)) / (parseFloat(fontSize) * 0.6)) - 1));
}

/** The reader's own JSON, drawn as they type it. Everything here runs in the page. */
function Own() {
  const [now, setNow] = useState<Typing>(() => ({ text: pretty(SAMPLES.energy.data, ROOM), sample: "energy", turn: 0 }));
  const [view, setView] = useState<keyof typeof OWN>("preview");
  const [room, setRoom] = useState(ROOM);
  // What the buttons replaced. A browser forgets its own undo when a script fills the box, so the keys are answered here.
  const [past, setPast] = useState<readonly (readonly [Typing, Typing])[]>([]);
  const [undone, setUndone] = useState<readonly (readonly [Typing, Typing])[]>([]);
  const box = useRef<HTMLTextAreaElement>(null);
  // Corrections stay when the data changes: that is what they are for.
  const [fixes, setFixes] = useState(NO_FIXES);
  const fixed = useDeferredValue(fixes);
  const { text } = now;
  const long = text.length > LONG;

  const soon = useDeferredValue(now);
  const settled = useSettled(now, 400);
  const reading = long ? settled : soon;
  const read = useMemo(() => readText(reading.text, fixed), [reading.text, fixed]);
  // While the text is not JSON, the last thing drawn stays, so a comma being typed does not empty the page.
  const last = useRef<{ readonly read: Reading; readonly turn: number }>(undefined);
  if ("parts" in read) last.current = { read, turn: reading.turn };
  const shown = last.current?.read;
  // A fault is told after a pause: half a word is not a mistake yet.
  const wrong = "parts" in read || reading !== now || settled !== now ? undefined : read;
  const spread = useMemo(() => {
    if (!("parts" in read) || !/[^\n]{100}/.test(reading.text)) return undefined;
    const laid = format(reading.text, room);
    return laid !== reading.text && laid.length <= MAX_TEXT ? laid : undefined;
  }, [read, reading.text, room]);

  // A phone is narrower than the sample was laid out for.
  useEffect(() => {
    const fits = roomIn(box.current);
    setRoom(fits);
    if (fits < ROOM) setNow((was) => (was.turn === 0 && was.sample === "energy" ? { ...was, text: pretty(SAMPLES.energy.data, fits) } : was));
  }, []);

  const go = (to: Typing) => {
    setNow({ ...to, turn: now.turn + 1 });
    for (const el of [box.current, box.current?.closest(".editor")]) el?.scrollTo({ top: 0 });
  };
  const put = (text: string, sample?: Sample) => {
    const to = { text, turn: 0, ...(sample ? { sample } : {}) };
    if (text !== now.text) {
      setPast([...past.slice(-20), [now, to]]);
      setUndone([]);
    }
    go(to);
  };
  const back = past.at(-1);
  const canUndo = back !== undefined && back[1].text === text;
  const undo = () => {
    setPast(past.slice(0, -1));
    setUndone([...undone, back!]);
    go(back![0]);
  };
  const again = undone.at(-1);
  const keys = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === "z" && !e.shiftKey && canUndo) undo();
    else if ((key === "y" || (key === "z" && e.shiftKey)) && again?.[0].text === text) {
      setUndone(undone.slice(0, -1));
      setPast([...past, again]);
      go(again[1]);
    } else return;
    e.preventDefault();
  };

  return (
    <Section id="own" title="Try your own data" intro={<p>Paste a JSON response and see the layout Parergon picks for it. Processed in your browser: no model is called, and nothing is sent.</p>}>
      <div className="trades" role="group" aria-label="Or start from a sample" onKeyDown={keys}>
        {(Object.keys(SAMPLES) as Sample[]).map((key) => (
          <button key={key} type="button" aria-pressed={key === now.sample} onClick={() => {
              // Another sample is other data, with nothing in it the corrections are about.
              if (key !== now.sample) setFixes(NO_FIXES);
              put(pretty(SAMPLES[key].data, roomIn(box.current)), key);
            }}>
            {SAMPLES[key].label}
          </button>
        ))}
      </div>
      <div className="pair">
        <figure className="given" onKeyDown={keys}>
          <figcaption>
            <label htmlFor="json">Your JSON</label>
            <span>
              {canUndo && back[0].sample === undefined ? (
                <button
                  type="button"
                  className="quiet"
                  onClick={() => {
                    undo();
                    box.current!.focus({ preventScroll: true });
                  }}
                >
                  Undo
                </button>
              ) : null}
              {spread !== undefined && reading === now ? (
                <button
                  type="button"
                  className="quiet"
                  onClick={() => {
                    put(spread);
                    box.current!.focus({ preventScroll: true });
                  }}
                >
                  Format
                </button>
              ) : null}
              {text !== "" ? (
                <button
                  type="button"
                  className="quiet"
                  onClick={() => {
                    put("");
                    box.current!.focus({ preventScroll: true });
                  }}
                >
                  Clear
                </button>
              ) : null}
            </span>
          </figcaption>
          <div className="editor" data-long={long || undefined} data-wrong={wrong !== undefined || undefined}>
            <div>
              {/* The colours are a copy of the text behind it. The box itself is a plain text area, and a long text is only that. */}
              {long ? null : (
                <pre aria-hidden="true">
                  <code>
                    <Typed text={text} off={wrong?.at === undefined ? undefined : { at: wrong.at, to: wrong.to! }} />
                    {"\n"}
                  </code>
                </pre>
              )}
              <textarea
                id="json"
                ref={box}
                value={text}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                placeholder='{ "total": 1265 }'
                aria-describedby="found"
                aria-invalid={wrong !== undefined || undefined}
                onChange={(e) => setNow({ text: e.target.value, turn: now.turn })}
                onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
                onDrop={(e) => {
                  // Left alone, a dropped file would open in place of this page.
                  const [file] = e.dataTransfer.files;
                  if (!file) return;
                  e.preventDefault();
                  void file.text().then((dropped) => put(dropped));
                }}
              />
            </div>
          </div>
          <div className="found" id="found" data-wrong={wrong !== undefined || undefined}>
            {/* Only this is announced. The list holds the boxes being typed in, and would be read out at every key. */}
            <p role="status" className={wrong === undefined ? "sr" : undefined}>
              {wrong?.why ?? shown?.none ?? shown?.parts.map((p) => `${p.path}: ${p.drawn}`).join(". ")}
            </p>
            {wrong === undefined && shown && shown.none === undefined ? (
              <ul>
                {shown.parts.map((part) => (
                  <PartRow key={`${part.at} ${part.path}`} part={part} fixes={fixes} onFix={setFixes} />
                ))}
                <LeftOut left={shown.left} onShow={(path) => setFixes(changed(fixes, path, undefined))} />
              </ul>
            ) : null}
          </div>
          {shown ? <Corrections fixes={fixes} problems={shown.problems} onFix={setFixes} /> : null}
          <Units />
        </figure>
        <figure className="made">
          <figcaption>
            <div className="switch" role="group" aria-label="Show the result as">
              {(Object.keys(OWN) as (keyof typeof OWN)[]).map((key) => (
                <button key={key} type="button" aria-pressed={key === view} onClick={() => setView(key)}>
                  {OWN[key]}
                </button>
              ))}
            </div>
            {view === "says" && shown ? <Copy key="says" label="Copy the descriptors" text={JSON.stringify(shown.says, null, 2)} /> : view === "code" ? <Copy key="code" label="Copy the code" text={codeFor(shown?.tidied, fixes)} /> : null}
          </figcaption>
          <div className="live" data-view={view} data-old={wrong !== undefined || undefined}>
            {view === "code" ? (
              <Code label="The code for this" code={codeFor(shown?.tidied, fixes)} point="descriptors={" />
            ) : !shown ? null : shown.none !== undefined ? (
              <div className="none">
                <p>{shown.none}</p>
                {shown.left.length > 0 && !shown.left.every((l) => l.why === "an empty list") ? (
                  <ul className="found">
                    <LeftOut left={shown.left} onShow={(path) => setFixes(changed(fixes, path, undefined))} />
                  </ul>
                ) : null}
              </div>
            ) : view === "preview" ? (
              <Drawn key={last.current!.turn} read={shown} />
            ) : (
              <Json label="The descriptors it worked out" value={shown.says} />
            )}
          </div>
        </figure>
      </div>
    </Section>
  );
}

const MOST_LEFT = 4;

/** What is in the data and not in the picture, so the picture never looks more complete than it is. */
function LeftOut({ left, onShow }: { readonly left: Reading["left"]; readonly onShow: (path: string) => void }) {
  return (
    <>
      {left.slice(0, MOST_LEFT).map(({ path, why, fix }, i) => (
        <li key={i} data-left>
          <code title={path}>{path}</code>
          <b>not shown</b>
          <span>
            {why} {fix ? <code>{fix}</code> : null}
          </span>
          {why === HIDDEN ? (
            <button type="button" className="quiet" onClick={() => onShow(path)}>
              Show<span className="sr"> {path}</span>
            </button>
          ) : null}
        </li>
      ))}
      {left.length > MOST_LEFT ? (
        <li data-left>
          <span>and {left.length - MOST_LEFT} more that are not shown</span>
        </li>
      ) : null}
    </>
  );
}

const OWN_MESSAGE = { id: "own", status: "complete", parts: [] } as const;

/** Apart from the box, so that a key typed there does not draw it again. */
const Drawn = memo(function Drawn({ read }: { readonly read: Reading }) {
  return <ParergonMessage message={OWN_MESSAGE} data={read.data as JsonValue} descriptors={read.says} mode="auto" />;
});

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

/** The first screen's sales data, with nothing said about it. */
const { words, data } = ANSWERS.sales;
const guessed = describeData(data);
const WHOLE = `import { useMemo } from "react";
import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { brands } from "@parergon/react/brand";
import { describeData } from "@parergon/react/describe";
import "@parergon/react/styles.css";

// text is what your model said, result is what your query returned.
export function Answer({ text, result }) {
  // Worked out once for each result, not for each word that streams in.
  const descriptors = useMemo(() => describeData(result), [result]);
  return (
    <ParergonProvider brand={brands.gallery}>
      <ParergonMessage message={text} data={result} descriptors={descriptors} />
    </ParergonProvider>
  );
}`;

function Start() {
  return (
    <Section
      id="start"
      title="One call describes your data"
      intro={
        <>
          <p>describeData reads a result and works out its labels, units and dates. ParergonMessage picks a layout from that. The labels come from your field names. Where one is wrong, write that descriptor yourself.</p>
          <p>It takes messages from the AI SDK, and parts of AG-UI and A2UI. It works with React 18 and 19 and its first load is under 45&nbsp;KB of compressed JavaScript, besides React. It is early and not on npm yet, so for now you run it from GitHub.</p>
          <p className="go">
            <a className="button" href="docs/quick-start/">
              Read the quick start
            </a>
            <a className="quiet" href="docs/automatic/">
              How it picks a layout
            </a>
          </p>
        </>
      }
    >
      <div className="pair sample">
        <figure>
          <figcaption>React</figcaption>
          <div className="steps">
            <Code label="Example code" code={ONE} point="describeData(result)" />
            <details>
              <summary>Full example, with the provider and styles</summary>
              <Code label="Full example" code={WHOLE} />
            </details>
            <h3>What describeData returns here</h3>
            <Json label="The descriptors for the sales data" value={guessed} />
          </div>
        </figure>
        <figure>
          <figcaption>Result, from the sales data at the top of this page</figcaption>
          <div className="live made">
            <ParergonMessage message={words} data={data} descriptors={guessed} />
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
