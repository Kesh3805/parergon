import { ParergonProvider, type Theme } from "@parergon/react";
import { AskAnswer, createTalk, type Ask, type Step, type Talk, type TalkOptions, type Turn } from "@parergon/react/ask";
import { brands } from "@parergon/react/brand";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { chosen, keep, onChosen } from "../../../landing/src/switch/choice";
import { reveal } from "../../../landing/src/switch/reveal";
import { docsUrl, homeUrl } from "../links";
import { Logo, Segmented, useMore } from "../shell";
import asks from "./asks.json";
import { EXAMPLES, type Example } from "./data";

/** What a real model wrote for each question, recorded (asks.json says which). It holds no figure from the data. */
const RECORDED = asks.asks as Readonly<Record<string, Readonly<Record<string, unknown>>>>;
const OWN = "own";

const optionsOf = (x: Example | undefined): Pick<TalkOptions, "today" | "terms"> | undefined => x && { today: x.today, ...(x.terms ? { terms: x.terms } : {}) };
const talkFor = (x: Example): Talk => createTalk(x.data, { ...optionsOf(x), say: async ({ prompt }) => RECORDED[x.id]?.[/\n\nQuestion: (.*)$/s.exec(prompt)?.[1] ?? ""] });

export function Page() {
  const [theme, setTheme] = useState<Theme>(chosen);
  const [open, setOpen] = useState(EXAMPLES[0]!.id);
  const [menu, setMenu] = useState(false);
  const strip = useRef<HTMLOListElement>(null);
  const more = useMore(strip);
  const [own, setOwn] = useState<{ readonly talk: Talk; readonly data: unknown }>();
  const talks = useMemo(() => new Map(EXAMPLES.map((x) => [x.id, talkFor(x)])), []);
  useEffect(() => { document.documentElement.dataset["theme"] = theme; }, [theme]);
  useEffect(() => onChosen(setTheme), []);
  useEffect(() => {
    if (!menu) return undefined;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    const onDown = (e: PointerEvent) => !(e.target as Element).closest("#settings, .display-toggle") && setMenu(false);
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onDown);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("pointerdown", onDown);
    };
  }, [menu]);
  const example = EXAMPLES.find((x) => x.id === open);
  const talk = example ? talks.get(example.id) : own?.talk;
  return (
    <ParergonProvider theme={theme} brand={brands.gallery}>
      <div className="app">
        <aside className="rail">
          <div className="mark">
            <a className="home" href={homeUrl()} aria-label="Parergon home">
              <Logo />
              <span className="mark-name">Parergon</span>
            </a>
            <button type="button" className="display-toggle" aria-label="Menu" aria-expanded={menu} aria-controls="settings" onClick={() => setMenu((m) => !m)}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7.5h12M4 12.5h12" /></svg>
            </button>
            <h1 className="mark-sub">Ask a question. The interface follows it, and every figure is worked out from the data.</h1>
          </div>
          <nav aria-label="Data">
            <ol className="convos" ref={strip} data-more-start={more.start || undefined} data-more-end={more.end || undefined}>
              {[...EXAMPLES.map((x) => [x.id, x.name] as const), [OWN, "Your own JSON"] as const].map(([id, name]) => (
                <li key={id}>
                  <button type="button" className="convo" aria-current={id === open ? "page" : undefined} onClick={() => setOpen(id)}>{name}</button>
                </li>
              ))}
            </ol>
          </nav>
          <div className="settings" id="settings" data-open={menu}>
            <nav className="links" aria-label="Project">
              <a href={homeUrl()}>Home</a>
              <a href={docsUrl()}>Docs</a>
              <a href="https://github.com/Kesh3805/parergon">GitHub</a>
            </nav>
            <Segmented label="Theme" value={theme} options={[["light", "Light"], ["dark", "Dark"], ["system", "Auto"]]} onChange={(next, from) => reveal(from, () => { keep(next); flushSync(() => setTheme(next)); })} />
          </div>
        </aside>
        <main className="main ask-main">
          {talk ? <Conversation key={open + (example ? "" : talk.openings.length)} talk={talk} data={example ? example.data : own?.data} example={example} onReset={example ? undefined : () => setOwn(undefined)} /> : <Own onTalk={(talk, data) => setOwn({ talk, data })} />}
        </main>
      </div>
    </ParergonProvider>
  );
}

function Conversation({ talk, data, example, onReset }: { talk: Talk; data: unknown; example: Example | undefined; onReset: (() => void) | undefined }) {
  const turns = useSyncExternalStore(talk.subscribe, () => talk.turns);
  const [lost, setLost] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const asked = new Set(turns.map((t) => t.question));
  const left: readonly (string | Step)[] = example ? example.questions.filter((q) => !asked.has(q)).slice(0, 3) : talk.openings.filter((s) => !asked.has(s.text)).slice(0, 4);

  // The first question is asked for the reader, so there is something to read.
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current || talk.turns.length) return;
    begun.current = true;
    if (example) void talk.ask(example.questions[0]!);
    else if (talk.openings[0]) talk.follow(talk.openings[0].text, talk.openings[0].ask);
  }, [talk, example]);

  const count = turns.length;
  const seen = useRef(count);
  useLayoutEffect(() => {
    const el = log.current;
    const last = el?.querySelector<HTMLElement>(".turn:last-child");
    if (el && last && count > seen.current && count > 1) {
      el.style.setProperty("--tail", `${Math.max(0, el.clientHeight - 90)}px`);
      el.scrollTo({ top: last.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 18, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
    seen.current = count;
  }, [count]);

  const ask = (q: string) => {
    const known = example?.questions.find((x) => x.toLowerCase().replace(/\W+/g, "") === q.toLowerCase().replace(/\W+/g, ""));
    const step = talk.openings.find((s) => s.text.toLowerCase() === q.toLowerCase());
    setLost(!known && !step);
    if (known) void talk.ask(known);
    else if (step) talk.follow(step.text, step.ask);
    return !!(known || step);
  };
  return (
    <>
      <header className="bar ask-bar">
        <Source talk={talk} example={example} />
        {onReset ? <button type="button" className="quiet" onClick={onReset}>Other JSON</button> : null}
      </header>
      <div className="log" ref={log}>
        <div className="log-inner">
          {turns.map((t) => <Work key={t.id} turn={t} data={data} options={optionsOf(example)} wrote={example?.questions.includes(t.question) ? "What the model wrote" : "The question as data"} />)}
        </div>
      </div>
      <div className="ask-foot">
        {left.length ? (
          <div className="ask-more" role="group" aria-label="Questions to ask">
            {left.map((q) => typeof q === "string"
              ? <button key={q} type="button" className="chip" onClick={() => ask(q)}>{q}</button>
              : <button key={q.text} type="button" className="chip" onClick={() => talk.follow(q.text, q.ask)}>{q.text}</button>)}
          </div>
        ) : null}
        <Composer onAsk={ask} onType={() => setLost(false)} />
        <p className="note" role="status">{lost ? "No model runs on this page, so it knows only the questions shown here. In your app, yours reads any question." : example ? `Questions were read by ${asks.model}, recorded. The rest runs in this page.` : "These questions came from the data itself. No model runs on this page."}</p>
      </div>
    </>
  );
}

function Work({ turn, data, options, wrote }: { turn: Turn; data: unknown; options: Pick<TalkOptions, "today" | "terms"> | undefined; wrote: string }) {
  const [ask, setAsk] = useState<Ask>();
  return (
    <article className="turn" aria-label={turn.question}>
      <div className="frame">
        <h2 className="ask">{turn.question}</h2>
        <div className="reply">
          <AskAnswer answer={turn} data={data} {...(options ? { options } : {})} onChange={setAsk} />
        </div>
        {turn.ok || ask ? (
          <details className="wrote">
            <summary>{turn.ok && (!ask || ask === turn.ask) ? wrote : "The question as data"}</summary>
            <pre>{JSON.stringify(ask ?? (turn.ok ? turn.ask : undefined), null, 2)}</pre>
          </details>
        ) : null}
      </div>
    </article>
  );
}

function Source({ talk, example }: { talk: Talk; example: Example | undefined }) {
  const first = talk.turns.find((t) => t.ok);
  const rows = first?.ok ? first.sheet.rows.length : undefined;
  return <p className="made">{example ? <><code>{example.tool}</code> gave back </> : "Your JSON has "}{rows ? `${rows} rows` : "no rows"}</p>;
}

function Composer({ onAsk, onType }: { onAsk: (q: string) => boolean; onType: () => void }) {
  const [value, setValue] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim() && onAsk(value.trim())) setValue("");
  };
  return (
    <form className="composer" onSubmit={submit}>
      <div className="composer-box">
        <label className="sr" htmlFor="ask">Your question</label>
        <textarea id="ask" rows={1} value={value} placeholder="Ask about this data" onChange={(e) => { setValue(e.target.value); onType(); }} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e); }} />
        <button type="submit" className="send" aria-label="Send" disabled={!value.trim()}>
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 15.5v-11M5 9l5-5 5 5" /></svg>
        </button>
      </div>
    </form>
  );
}

const SAMPLE = `[
  { "store": "Lisbon", "sales": 48200, "target": 45000, "month": "2026-11" },
  { "store": "Porto", "sales": 31900, "target": 36000, "month": "2026-11" }
]`;

function Own({ onTalk }: { onTalk: (t: Talk, data: unknown) => void }) {
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState("");
  const start = (e: FormEvent) => {
    e.preventDefault();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch (error) {
      return setWrong(`That is not JSON yet. ${error instanceof Error ? error.message : ""}`);
    }
    const talk = createTalk(data, { today: new Date().toISOString().slice(0, 10) });
    if (!talk.openings.length) return setWrong("There is no list of rows with figures or names in it. Try the result of a tool or an API call.");
    onTalk(talk, data);
  };
  return (
    <div className="own">
      <form className="frame" onSubmit={start}>
        <h2 className="ask">Try it on your own JSON</h2>
        <p className="own-note">A tool result or an API response with rows in it. It stays in this page.</p>
        <label className="sr" htmlFor="json">JSON</label>
        <textarea id="json" value={text} placeholder={SAMPLE} spellCheck={false} aria-invalid={!!wrong} aria-describedby="json-wrong" onChange={(e) => { setText(e.target.value); setWrong(""); }} />
        <p id="json-wrong" className="own-wrong" role="alert">{wrong}</p>
        <button type="submit" className="go" disabled={!text.trim()}>Ask about it</button>
      </form>
    </div>
  );
}
