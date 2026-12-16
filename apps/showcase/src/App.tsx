import { flushSync } from "react-dom";
import type { Policy } from "@parergon/core";
import { Markdown } from "@parergon/react/markdown";
import { brands, createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, s, type Catalog, type EngineStore, type HostAction, type Theme } from "@parergon/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { CONVERSATIONS, OFFLINE, refusal, route, type Answer } from "./conversations";
import { asMarkdown } from "./markdown";
import { materials } from "./materials";
import { docsUrl, studioUrl } from "./links";
import { quizEntry } from "./quiz";
import { eventsOf, play, type Playback } from "./stream";

/* The host: its catalog (the built-in one plus its own Quiz), its actions, and its brand: the Gallery preset. */

const catalog: Catalog = { ...defaultCatalog, Quiz: quizEntry as never };
const registry = registryFromCatalog(catalog);
const policy: Policy = { actions: ["choose_plan"] };

const actions: Record<string, HostAction> = {
  choose_plan: {
    schema: s.object({ plan: s.literal("Starter", "Team", "Business"), seats: s.number() }),
    confirm: (p) => {
      const why = refusal(String(p?.["plan"]), Number(p?.["seats"]));
      if (why) throw new Error(why);
      return `Switch to ${String(p?.["plan"])} for ${String(p?.["seats"])} seats? This is a demo: nothing is charged.`;
    },
    handler: (p) =>
      new Promise((resolve, reject) =>
        setTimeout(() => {
          const why = refusal(String(p?.["plan"]), Number(p?.["seats"]));
          if (why) reject(new Error(why));
          else resolve({ message: `Switched to ${String(p?.["plan"])}, ${String(p?.["seats"])} seats.` });
        }, 700),
      ),
  },
};

/* Turns ------------------------------------------------------------------------------------ */

interface Turn {
  readonly id: string;
  readonly question: string;
  readonly answer: Answer;
  /** The recorded question this answers, when it is not the one that was typed. */
  readonly closest?: string;
  readonly store: EngineStore;
  readonly playback: Playback;
}

const STUDIO = studioUrl();
const DOCS = docsUrl();

let counter = 0;
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function startTurn(question: string, instant = reducedMotion()): Turn {
  const match = route(question);
  const answer = match?.answer ?? OFFLINE;
  const id = `${answer.id}-${++counter}`;
  const store = createEngineStore({ registry, policy, record: false });
  return { id, question, answer, store, ...(match && match.question !== question ? { closest: match.question } : {}), playback: play(store, eventsOf(answer, id), instant) };
}

function useMessage(turn: Turn | undefined) {
  return useSyncExternalStore(
    useCallback((listener) => turn?.store.subscribe(listener) ?? (() => {}), [turn]),
    () => turn?.store.getMessage(turn.id),
  );
}

/** Typed questions survive a reload; their answers are recorded, so only the questions are kept. */
const ASKED = "parergon.showcase.asked";
function loadAsked(): Record<string, string[]> {
  try {
    return (JSON.parse(sessionStorage.getItem(ASKED) ?? "{}") as Record<string, string[]>) ?? {};
  } catch {
    return {};
  }
}

/* Preferences ------------------------------------------------------------------------------ */

type Renderer = "rich" | "markdown";
interface Prefs {
  readonly theme: Theme;
  readonly renderer: Renderer;
}
const PREFS = "parergon.showcase.v1";
function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) ?? "{}") as Partial<Prefs>;
    return { theme: p.theme === "light" || p.theme === "dark" ? p.theme : "system", renderer: p.renderer === "markdown" ? "markdown" : "rich" };
  } catch {
    return { theme: "system", renderer: "rich" };
  }
}

const idFromHash = () => {
  const id = new URLSearchParams(location.hash.slice(1)).get("c");
  return CONVERSATIONS.some((c) => c.id === id) ? id! : CONVERSATIONS[0]!.id;
};

/* App -------------------------------------------------------------------------------------- */

export function App() {
  const [prefs, setPrefs] = useState(loadPrefs);
  const [active, setActive] = useState(idFromHash);
  const [turns, setTurns] = useState<Record<string, Turn[]>>({});
  const [menu, setMenu] = useState(false);
  const conversation = CONVERSATIONS.find((c) => c.id === active)!;
  const list = turns[active] ?? [];

  useEffect(() => localStorage.setItem(PREFS, JSON.stringify(prefs)), [prefs]);
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
  }, [prefs.theme]);
  useEffect(() => {
    const onHash = () => setActive(idFromHash());
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  // A conversation streams its recorded answer the first time it is opened.
  useEffect(() => {
    setTurns((t) => {
      if (t[active]) return t;
      const asked = loadAsked()[active] ?? [];
      return { ...t, [active]: [startTurn(conversation.question, asked.length > 0 || undefined), ...asked.map((q) => startTurn(q, true))] };
    });
  }, [active, conversation]);

  const open = (id: string) => {
    setMenu(false);
    location.hash = `c=${id}`; // A history entry, so Back returns to the previous conversation.
  };
  const ask = (question: string) => {
    const asked = loadAsked();
    sessionStorage.setItem(ASKED, JSON.stringify({ ...asked, [active]: [...(asked[active] ?? []), question] }));
    setTurns((t) => ({ ...t, [active]: [...(t[active] ?? []), startTurn(question)] }));
  };
  const latest = list[list.length - 1];
  const streaming = useMessage(latest)?.status === "streaming";
  const narrow = useNarrow();
  const label = (
    <WallLabel title={conversation.flagship} blurb={conversation.blurb} turn={latest} renderer={prefs.renderer}>
      <Segmented label="Show as" value={prefs.renderer} options={[["rich", "Rich"], ["markdown", "Markdown"]]} onChange={(renderer) => setPrefs((p) => ({ ...p, renderer }))} />
    </WallLabel>
  );
  // On a phone the conversations are a strip: keep the open one in view.
  const strip = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = strip.current;
    const pill = el?.querySelector<HTMLElement>("[aria-current]");
    if (el && pill && el.scrollWidth > el.clientWidth) el.scrollTo({ left: pill.offsetLeft - (el.clientWidth - pill.offsetWidth) / 2, behavior: "instant" });
  }, [active]);
  useEffect(() => {
    if (!menu) return undefined;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setMenu(false);
    const onDown = (e: PointerEvent) => !(e.target as Element).closest("#settings, .display-toggle") && setMenu(false);
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onDown);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("pointerdown", onDown);
    };
  }, [menu]);

  return (
    <ParergonProvider theme={prefs.theme} registry={catalog} actions={actions} brand={brands.gallery} markdown={Markdown}>
      <div className="app">
        <aside className="rail">
          <div className="mark">
            <span className="mark-name">Parergon</span>
            <button type="button" className="display-toggle" aria-expanded={menu} aria-controls="settings" onClick={() => setMenu((m) => !m)}>
              Menu
            </button>
            <p className="mark-sub"><span>AI answers as real interface.</span> <span>An SDK for React.</span></p>
          </div>
          <nav aria-label="Conversations">
            <ol className="convos" ref={strip}>
              {CONVERSATIONS.map((c) => (
                <li key={c.id}>
                  <button type="button" className="convo" aria-current={c.id === active ? "page" : undefined} onClick={() => open(c.id)}>
                    {narrow ? c.flagship : c.title}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          {narrow ? null : label}
          <div className="settings" id="settings" data-open={menu}>
            <nav className="links" aria-label="Project">
              <a href={DOCS}>Docs</a>
              <a href={STUDIO}>Studio</a>
              <a href="https://github.com/Kesh3805/parergon">GitHub</a>
            </nav>
            <Segmented label="Theme" value={prefs.theme} options={[["light", "Light"], ["dark", "Dark"], ["system", "Auto"]]} onChange={(theme) => fade(() => setPrefs((p) => ({ ...p, theme })))} />
          </div>
        </aside>

        <main className="main">
          <Log key={active} id={active} turns={list} renderer={prefs.renderer} onOpen={open}>
            {narrow ? label : null}
          </Log>
          <Composer onAsk={ask} streaming={streaming} onStop={() => latest?.playback.stop()} />
        </main>
      </div>
    </ParergonProvider>
  );
}

let fading: ViewTransition | undefined;
/** Light and dark cross-fade where the browser can take a picture of the page first. */
function fade(change: () => void) {
  if (typeof document.startViewTransition !== "function" || reducedMotion()) change();
  else {
    fading?.skipTransition();
    fading = document.startViewTransition(() => flushSync(change));
  }
}

/** Below this width the rail becomes a header and the wall label joins the works. Matches showcase.css. */
const NARROW = "(max-width: 960px)";
function useNarrow() {
  return useSyncExternalStore(
    useCallback((listener) => {
      const query = matchMedia(NARROW);
      query.addEventListener("change", listener);
      return () => query.removeEventListener("change", listener);
    }, []),
    () => matchMedia(NARROW).matches,
  );
}

/** The label beside the work: what it is, and what the newest answer is made of. */
function WallLabel({ title, blurb, turn, renderer, children }: { title: string; blurb: string; turn: Turn | undefined; renderer: Renderer; children: ReactNode }) {
  const message = useMessage(turn);
  const done = message && message.status !== "streaming";
  return (
    <header className="label">
      <h1>{title}</h1>
      <p>{blurb}</p>
      <p className="label-made">
        {message && turn ? (renderer === "markdown" ? "Markdown, from the same message" : materials(message, turn.answer)) : "\u00a0"}
        <br />
        {done && turn ? `${turn.playback.delivered()} events, ${message.refused?.length ? `${message.refused.length} refused` : "none refused"}` : "Arriving"}
      </p>
      {children}
    </header>
  );
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="seg-row">
      <span className="seg-label" id={`seg-${label}`}>
        {label}
      </span>
      <div className="seg" role="group" aria-labelledby={`seg-${label}`}>
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

/*
 * Conversation log. A new question scrolls to the top and its answer grows beneath it; the log
 * never follows the stream, so the reader keeps their place while text arrives.
 */

const places = new Map<string, number>();

function Log({ id, turns, renderer, onOpen, children }: { id: string; turns: readonly Turn[]; renderer: Renderer; onOpen: (id: string) => void; children: ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);
  const count = turns.length;
  const seen = useRef(count);

  useLayoutEffect(() => {
    const el = scroller.current;
    const latest = el?.querySelector<HTMLElement>(".turn:last-child");
    const asked = count > seen.current && seen.current > 0;
    seen.current = count;
    if (!el || !latest || count < 2) return;
    el.style.setProperty("--tail", `${Math.max(0, el.clientHeight - 120)}px`);
    const top = latest.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 20;
    if (asked) el.scrollTo({ top, behavior: reducedMotion() ? "instant" : "smooth" });
  }, [count]);
  // Coming back to a conversation returns to where the reader was.
  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: places.get(id) ?? 0, behavior: "instant" });
  }, [id]);

  return (
    <div className="log" ref={scroller} onScroll={(e) => places.set(id, e.currentTarget.scrollTop)}>
      <div className="log-inner">
        {children}
        {turns.map((t) => (
          <TurnView key={t.id} turn={t} renderer={renderer} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

function TurnView({ turn, renderer, onOpen }: { turn: Turn; renderer: Renderer; onOpen: (id: string) => void }) {
  const message = useMessage(turn);
  const status = message?.status ?? "streaming";
  const markdown = useMemo(() => (renderer === "markdown" && message ? asMarkdown(turn.store, message, turn.answer) : undefined), [renderer, message, turn]);
  return (
    <article className="turn" aria-label={turn.question}>
      <div className="frame">
      <h2 className="ask" data-long={turn.question.length > 90 || undefined}>{turn.question}</h2>
      <div className="reply" data-streaming={status === "streaming" || undefined}>
        {turn.closest ? <p className="closest">Closest recorded answer: {turn.closest}</p> : null}
        {markdown !== undefined ? (
          <ParergonMessage message={markdown} mode="markdown" streaming={status === "streaming"} />
        ) : (
          <ParergonMessage store={turn.store} messageId={turn.id} mode={turn.answer.mode} {...(turn.answer.descriptors ? { descriptors: turn.answer.descriptors } : {})} />
        )}
        {turn.answer === OFFLINE && status !== "streaming" ? (
          <ul className="suggest">
            {CONVERSATIONS.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => onOpen(c.id)}>
                  {c.question}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {status === "streaming" ? (
          <span className="writing" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        ) : null}
      </div>
      </div>
    </article>
  );
}

function Composer({ onAsk, streaming, onStop }: { onAsk: (q: string) => void; streaming: boolean; onStop: () => void }) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const submit = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault();
      const q = value.trim();
      if (!q || streaming) return;
      onAsk(q);
      setValue("");
    },
    [value, onAsk, streaming],
  );
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e as unknown as FormEvent);
  };
  // Grows with its text, wrapped lines included, up to the CSS max-height.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <form className="composer" onSubmit={submit}>
      <div className="composer-box">
        <label className="sr" htmlFor="ask">
          Your question
        </label>
        <textarea id="ask" ref={ref} rows={1} value={value} placeholder="Ask a question" onChange={(e) => setValue(e.target.value)} onKeyDown={onKey} />
        {/* Keys keep these two separate elements: one reused button would turn into a submit button mid-click. */}
        {streaming ? (
          <button key="stop" type="button" className="send" aria-label="Stop" onClick={onStop}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <rect x="6" y="6" width="8" height="8" rx="1" />
            </svg>
          </button>
        ) : (
          <button key="send" type="submit" className="send" aria-label="Send" disabled={!value.trim()}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M10 15.5v-11M5 9l5-5 5 5" />
            </svg>
          </button>
        )}
      </div>
      <p className="note">Recorded answers, streamed through the real engine. No model is called.</p>
    </form>
  );
}
