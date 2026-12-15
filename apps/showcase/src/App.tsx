import type { Policy } from "@parergon/core";
import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, s, type Brand, type Catalog, type EngineStore, type HostAction, type Theme } from "@parergon/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";
import { CONVERSATIONS, route, type Answer } from "./conversations";
import { quizEntry } from "./quiz";
import { eventsOf, play } from "./stream";

/* The host: its catalog (the built-in one plus its own Quiz), its actions, and its brand. */

const catalog: Catalog = { ...defaultCatalog, Quiz: quizEntry as never };
const registry = registryFromCatalog(catalog);
const policy: Policy = { actions: ["choose_plan"] };

const actions: Record<string, HostAction> = {
  choose_plan: {
    schema: s.object({ plan: s.literal("Starter", "Team", "Business"), seats: s.number() }),
    confirm: (p) => `Switch to ${String(p?.["plan"])} for ${String(p?.["seats"])} seats? This is a demo: nothing is charged.`,
    handler: (p) =>
      new Promise((resolve, reject) =>
        setTimeout(() => (p?.["plan"] === "Starter" && Number(p["seats"]) > 10 ? reject(new Error("Starter allows up to 10 seats.")) : resolve(p)), 700),
      ),
  },
};

const folio: Brand = {
  name: "Folio",
  fontDisplay: '"Newsreader Variable", ui-serif, Georgia, serif',
  radius: "6px",
  light: { background: "#f7f4ee", text: "#1c1b18", muted: "#55524b", surface: "#efebe3", border: "#ddd7cc", controlBorder: "#7c766b", accent: "#1d5c48", accentContrast: "#ffffff", focus: "#1d5c48" },
  dark: { background: "#141311", text: "#ece8e0", muted: "#a8a297", surface: "#1f1d1a", border: "#2e2c28", controlBorder: "#7f796e", accent: "#86cfb0", accentContrast: "#0d211a", focus: "#86cfb0" },
};

/* Turns ------------------------------------------------------------------------------------ */

interface Turn {
  readonly id: string;
  readonly question: string;
  readonly answer: Answer;
  readonly store: EngineStore;
  cancel?: () => void;
}

let counter = 0;
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function startTurn(question: string, answer: Answer): Turn {
  const id = `${answer.id}-${++counter}`;
  const store = createEngineStore({ registry, policy, record: false });
  const turn: Turn = { id, question, answer, store };
  turn.cancel = play(store, eventsOf(answer, id), reducedMotion());
  return turn;
}

function useStatus(turn: Turn) {
  return useSyncExternalStore(turn.store.subscribe, () => turn.store.getMessage(turn.id)?.status ?? "streaming");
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
    setTurns((t) => (t[active] ? t : { ...t, [active]: [startTurn(conversation.question, conversation.answer)] }));
  }, [active, conversation]);
  useEffect(() => () => Object.values(turns).flat().forEach((t) => t.cancel?.()), []); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (id: string) => {
    setMenu(false);
    history.replaceState(null, "", `#c=${id}`);
    setActive(id);
  };
  const ask = (question: string) => setTurns((t) => ({ ...t, [active]: [...(t[active] ?? []), startTurn(question, route(question))] }));
  const index = CONVERSATIONS.indexOf(conversation);

  return (
    <ParergonProvider theme={prefs.theme} registry={catalog} actions={actions} brand={folio}>
      <div className="app">
        <aside className="rail">
          <div className="mark">
            <span className="mark-name">Parergon</span>
            <span className="mark-sub">Showcase</span>
            <button type="button" className="display-toggle" aria-expanded={menu} aria-controls="settings" onClick={() => setMenu((m) => !m)}>
              Display
            </button>
          </div>
          <nav aria-label="Conversations">
            <ol className="convos">
              {CONVERSATIONS.map((c, i) => (
                <li key={c.id}>
                  <button type="button" className="convo" aria-current={c.id === active ? "page" : undefined} onClick={() => open(c.id)}>
                    <span className="convo-n" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                    <span className="convo-text">
                      <span className="convo-kind">{c.flagship}</span>
                      <span className="convo-title">{c.title}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <div className="settings" id="settings" data-open={menu}>
            <Segmented label="Answers" value={prefs.renderer} options={[["rich", "Rich"], ["markdown", "Markdown"]]} onChange={(renderer) => setPrefs((p) => ({ ...p, renderer }))} />
            <Segmented label="Theme" value={prefs.theme} options={[["light", "Light"], ["dark", "Dark"], ["system", "Auto"]]} onChange={(theme) => setPrefs((p) => ({ ...p, theme }))} />
          </div>
        </aside>

        <main className="main">
          <header className="head">
            <p className="eyebrow">
              <span>{String(index + 1).padStart(2, "0")}</span> {conversation.flagship}
            </p>
            <h1>{conversation.title}</h1>
            <p className="blurb">{conversation.blurb}</p>
          </header>
          <Log key={active} turns={list} renderer={prefs.renderer} />
          <Composer onAsk={ask} placeholder={`Ask a follow-up, or something else`} />
        </main>
      </div>
    </ParergonProvider>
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

function Log({ turns, renderer }: { turns: readonly Turn[]; renderer: Renderer }) {
  const scroller = useRef<HTMLDivElement>(null);
  const count = turns.length;

  useLayoutEffect(() => {
    const el = scroller.current;
    const latest = el?.querySelector<HTMLElement>(".turn:last-child");
    if (!el || !latest || count < 2) return;
    el.style.setProperty("--tail", `${Math.max(0, el.clientHeight - 120)}px`);
    const top = latest.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 24;
    el.scrollTo({ top, behavior: reducedMotion() ? "instant" : "smooth" });
  }, [count]);

  return (
    <div className="log" ref={scroller}>
      <div className="log-inner">
        {turns.map((t) => (
          <TurnView key={t.id} turn={t} renderer={renderer} />
        ))}
      </div>
    </div>
  );
}

function TurnView({ turn, renderer }: { turn: Turn; renderer: Renderer }) {
  const status = useStatus(turn);
  const mode = renderer === "markdown" ? "markdown" : turn.answer.mode;
  return (
    <article className="turn" aria-label={turn.question}>
      <h2 className="ask">{turn.question}</h2>
      <div className="reply" data-streaming={status === "streaming" || undefined}>
        <ParergonMessage store={turn.store} messageId={turn.id} mode={mode} {...(turn.answer.descriptors ? { descriptors: turn.answer.descriptors } : {})} />
        {status === "streaming" ? (
          <span className="writing" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        ) : null}
      </div>
    </article>
  );
}

function Composer({ onAsk, placeholder }: { onAsk: (q: string) => void; placeholder: string }) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const submit = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault();
      const q = value.trim();
      if (!q) return;
      onAsk(q);
      setValue("");
    },
    [value, onAsk],
  );
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e as unknown as FormEvent);
  };
  const rows = useMemo(() => Math.min(5, value.split("\n").length), [value]);
  return (
    <form className="composer" onSubmit={submit}>
      <div className="composer-box">
        <label className="sr" htmlFor="ask">
          Your question
        </label>
        <textarea id="ask" ref={ref} rows={rows} value={value} placeholder={placeholder} onChange={(e) => setValue(e.target.value)} onKeyDown={onKey} />
        <button type="submit" className="send" aria-label="Send" disabled={!value.trim()}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 15.5v-11M5 9l5-5 5 5" />
          </svg>
        </button>
      </div>
      <p className="note">Offline: answers are recorded and streamed through the real Parergon engine. No model is called.</p>
    </form>
  );
}
