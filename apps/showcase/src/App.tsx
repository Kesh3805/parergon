import { flushSync } from "react-dom";
import type { Policy } from "@parergon/core";
import { Markdown } from "@parergon/react/markdown";
import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, s, type Catalog, type EngineStore, type HostAction, type Theme } from "@parergon/react";
import { brands } from "@parergon/react/brand";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { CONVERSATIONS, FORGED, OFFLINE, refusal, route, type Answer } from "./conversations";
import { asMarkdown } from "./markdown";
import { materials } from "./materials";
import { docsUrl, studioUrl } from "./links";
import { extraCatalog } from "@parergon/react/extras";
import { designCatalog, packs } from "@parergon/react/packs";
import { quizEntry } from "./quiz";
import { eventsOf, play, type Playback } from "./stream";

/* The host: its catalog (the built-in one plus its own Quiz), its actions, and its brand: the Gallery preset. */

const catalog: Catalog = { ...defaultCatalog, ...extraCatalog, ...packs.travel.catalog, ...designCatalog, Quiz: quizEntry as never };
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
  const [stopped, setStopped] = useState<string>();
  const narrow = useNarrow();
  // On a phone the conversations are a strip: keep the open one in view.
  const strip = useRef<HTMLOListElement>(null);
  const more = useMore(strip);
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

  // On the logo's row where the rail is a header, over the work where it is not.
  const showAs = <Segmented label="Show as" value={prefs.renderer} options={[["rich", "Rich"], ["markdown", "Markdown"]]} onChange={(renderer) => setPrefs((p) => ({ ...p, renderer }))} />;

  return (
    <ParergonProvider theme={prefs.theme} registry={catalog} actions={actions} brand={brands.gallery} markdown={Markdown}>
      <div className="app">
        <aside className="rail">
          <div className="mark">
            <Logo />
            <span className="mark-name">Parergon</span>
            {narrow ? showAs : null}
            <button type="button" className="display-toggle" aria-label="Menu" aria-expanded={menu} aria-controls="settings" onClick={() => setMenu((m) => !m)}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M4 7.5h12M4 12.5h12" />
              </svg>
            </button>
            <p className="mark-sub">Interactive AI responses for React.</p>
          </div>
          <nav aria-label="Conversations">
            <ol className="convos" ref={strip} data-more-start={more.start || undefined} data-more-end={more.end || undefined}>
              {CONVERSATIONS.map((c) => (
                <li key={c.id}>
                  <button type="button" className="convo" aria-current={c.id === active ? "page" : undefined} onClick={() => open(c.id)}>
                    {narrow ? c.flagship : c.title}
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className="convo" disabled={streaming} onClick={() => ask(FORGED.question)}>
                  {narrow ? "A made-up number" : "What if the model makes up a number?"}
                </button>
              </li>
            </ol>
          </nav>
          <div className="settings" id="settings" data-open={menu}>
            <nav className="links" aria-label="Project">
              <a href={DOCS}>Docs</a>
              <a href={STUDIO}>Studio</a>
              <a href="https://github.com/Kesh3805/parergon">GitHub</a>
            </nav>
            <Segmented label="Theme" value={prefs.theme} options={[["light", "Light"], ["dark", "Dark"], ["system", "Auto"]]} onChange={(theme, from) => reveal(from, () => setPrefs((p) => ({ ...p, theme })))} />
          </div>
        </aside>

        <main className="main">
          <Bar title={latest?.answer === FORGED.answer ? "A made-up number" : conversation.flagship} turn={latest} renderer={prefs.renderer}>
            {narrow ? null : showAs}
          </Bar>
          <Log key={active} id={active} turns={list} renderer={prefs.renderer} onOpen={open} />
          <Composer onAsk={ask} streaming={streaming} onStop={() => {
            latest?.playback.stop();
            setStopped(latest?.id);
          }} />
          <p className="sr" role="status">
            {latest ? (streaming ? `Answering: ${latest.question}` : stopped === latest.id ? "Stopped." : "Answer complete.") : ""}
          </p>
        </main>
      </div>
    </ParergonProvider>
  );
}

/** A ribbon folded once into a P. The same drawing as docs/assets/logo.svg. */
function Logo() {
  return (
    <svg className="logo" viewBox="-1 -1 34 34" aria-hidden="true">
      <path d="M3.13 9.13C8.34 8.09 13.12 1.72 23.54 1.72C28.81 1.72 32 4.54 32 9.2C32 16.18 25.38 21.09 17.16 21.21C14.1 21.26 12.26 21.58 11.77 23.54C10.85 27.59 8.7 30.28 4.9 30.28C1.96 30.28 0 28.57 0 25.87C0 19.49 6.5 17.16 13.98 13.27C14.57 12.96 15.03 13.36 14.79 13.88L14.26 14.98C13.71 16.13 14.16 16.85 15.33 17.12C16.8 17.46 18.39 17.62 19.98 17.59C23.3 17.54 25.13 16.18 25.13 13.98C25.13 11.16 22.19 9.56 18.15 10.3C13.12 11.22 9.56 14.47 4.29 16C3.49 16.23 3.13 15.88 3.19 15.14C3.3 13.61 3.13 12.08 2.73 10.42C2.56 9.69 2.64 9.23 3.13 9.13Z" />
    </svg>
  );
}

let revealing: ViewTransition | undefined;
/** The other theme spreads from the switch that asked for it, where the browser can take a picture of the page first. */
function reveal(from: Element, change: () => void) {
  if (typeof document.startViewTransition !== "function" || reducedMotion()) return change();
  revealing?.skipTransition();
  const box = from.getBoundingClientRect();
  const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const now = document.startViewTransition(() => flushSync(change));
  revealing = now;
  void now.ready.then(
    () => document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 420, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }),
    () => {}, // Skipped: the next one is on its way.
  );
}

/** Whether a strip has more to see on either side, so only that side fades. */
function useMore(strip: RefObject<HTMLElement | null>) {
  const [more, setMore] = useState({ start: false, end: false });
  useEffect(() => {
    const el = strip.current;
    if (!el) return undefined;
    const check = () => {
      const start = el.scrollLeft > 2;
      const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setMore((was) => (was.start === start && was.end === end ? was : { start, end }));
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    el.addEventListener("scroll", check, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", check);
    };
  }, [strip]);
  return more;
}

/** Below this width the rail becomes a header. Matches showcase.css. */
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

/** Over the work: what the newest answer is made of, and beside it the way to see it as plain Markdown. */
function Bar({ title, turn, renderer, children }: { title: string; turn: Turn | undefined; renderer: Renderer; children: ReactNode }) {
  const message = useMessage(turn);
  const done = message && message.status !== "streaming";
  return (
    <header className="bar">
      <h1 className="sr">{title}</h1>
      <p className="made">
        {done && turn ? `${renderer === "markdown" ? "Markdown, from the same message" : materials(message, turn.answer)}. ${turn.playback.delivered()}\u00a0events, ${message.refused?.length ? `${message.refused.length} refused` : "none refused"}.` : "\u00a0"}
      </p>
      {children}
    </header>
  );
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T, from: Element) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={(e) => onChange(v, e.currentTarget)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/*
 * Conversation log. A new question scrolls to the top and its answer grows beneath it; the log
 * never follows the stream, so the reader keeps their place while text arrives.
 */

const places = new Map<string, number>();

function Log({ id, turns, renderer, onOpen }: { id: string; turns: readonly Turn[]; renderer: Renderer; onOpen: (id: string) => void }) {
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
        {turns.map((t) => (
          <TurnView key={t.id} turn={t} renderer={renderer} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

/** The frame grows to its contents instead of jumping: the drawn frame trails the real one and catches up. */
function useFollow(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver !== "function" || reducedMotion()) return undefined;
    let height = el.offsetHeight;
    let width = el.offsetWidth;
    let running: Animation | undefined;
    const observer = new ResizeObserver(() => {
      const grew = el.offsetHeight - height;
      const turned = el.offsetWidth !== width;
      height = el.offsetHeight;
      width = el.offsetWidth;
      if (grew === 0 || turned) return;
      const behind = running?.playState === "running" ? parseFloat(getComputedStyle(el, "::before").bottom) || 0 : 0;
      running?.cancel();
      // The answer shows only as far as the frame has come, as a blind shows a window.
      const reply = el.querySelector<HTMLElement>(".reply");
      const below = reply ? el.getBoundingClientRect().bottom - reply.getBoundingClientRect().bottom - el.clientTop : 0;
      reply?.animate({ clipPath: [`inset(-99px -99px ${behind + grew - below}px)`, `inset(-99px -99px ${-below}px)`] }, { duration: 360, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
      running = el.animate({ bottom: [`${behind + grew}px`, "0px"] }, { duration: 360, easing: "cubic-bezier(0.16, 1, 0.3, 1)", pseudoElement: "::before" });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
}

function TurnView({ turn, renderer, onOpen }: { turn: Turn; renderer: Renderer; onOpen: (id: string) => void }) {
  const message = useMessage(turn);
  const status = message?.status ?? "streaming";
  const markdown = useMemo(() => (renderer === "markdown" && message ? asMarkdown(turn.store, message, turn.answer) : undefined), [renderer, message, turn]);
  const frame = useRef<HTMLDivElement>(null);
  useFollow(frame);
  return (
    <article className="turn" aria-label={turn.question}>
      <div className="frame" ref={frame}>
      <h2 className="ask" data-long={turn.question.length > 90 || undefined}>{turn.question}</h2>
      <div className="reply" data-streaming={status === "streaming" || undefined}>
        {turn.closest ? <p className="closest">Closest recorded answer: {turn.closest}</p> : null}
        {markdown !== undefined ? (
          <ParergonMessage message={markdown} mode="markdown" streaming={status === "streaming"} />
        ) : (
          <ParergonMessage store={turn.store} messageId={turn.id} mode={turn.answer.mode} {...(turn.answer.descriptors ? { descriptors: turn.answer.descriptors } : {})} />
        )}
        {turn.answer === FORGED.answer && status !== "streaming" ? (
          <div className="told">
            <h3>What your app was told</h3>
            {turn.store.getDiagnostics(turn.id).map((d, i) => (
              <p key={i}>
                <code>{d.code}</code> {d.message}
              </p>
            ))}
          </div>
        ) : null}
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
  const onStopButton = useRef(false);
  // Stop goes when the answer ends. Whoever had it focused is put back where they type.
  useEffect(() => {
    if (!streaming && onStopButton.current) ref.current?.focus();
    onStopButton.current = false;
  }, [streaming]);
  const submit = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault();
      const q = value.trim();
      if (!q || streaming) return;
      onAsk(q);
      setValue("");
      ref.current?.focus();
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
          <button key="stop" type="button" className="send" aria-label="Stop" onFocus={(e) => (onStopButton.current = e.currentTarget.matches(":focus-visible"))} onBlur={() => streaming && (onStopButton.current = false)} onClick={onStop}>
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
      <p className="note">Recorded answers<span>, streamed through the real engine</span>. No model is called.</p>
    </form>
  );
}
