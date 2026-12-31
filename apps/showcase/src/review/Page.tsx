import font from "@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2?inline";
import type { McpUiHostContext } from "@modelcontextprotocol/ext-apps/app-bridge";
import { ParergonMessage, ParergonProvider, type Theme } from "@parergon/react";
import { brands } from "@parergon/react/brand";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { chosen, keep, onChosen } from "../../../landing/src/switch/choice";
import { reveal } from "../../../landing/src/switch/reveal";
import { docsUrl, homeUrl } from "../links";
import { Logo, Segmented } from "../shell";
import type { Chat, Issue } from "./engine";
import recorded from "./recorded.json";

/** The larger part of the page. What can be read is there before it. */
const engine = import("./engine");
const REPO = "harbour-notes/app";
const SOURCE = "https://github.com/Kesh3805/parergon/tree/main/experiments/review";
interface Scene {
  readonly id: "sort" | "close";
  readonly name: string;
  readonly question: string;
  /** The issue somebody else changes meanwhile. */
  readonly other: number;
}
const SCENES: readonly Scene[] = [
  { id: "sort", name: "Sort what came in", question: "Sort the open issues with labels, and mark what is urgent.", other: 114 },
  { id: "close", name: "Close what is done", question: "Which old issues can be closed?", other: 126 },
];

const night = matchMedia("(prefers-color-scheme: dark)");
const useNight = () => useSyncExternalStore((on) => { night.addEventListener("change", on); return () => night.removeEventListener("change", on); }, () => night.matches);
/** What a chat app tells a page about its looks. The list takes over the colours and the typeface of this one. */
const looks = (dark: boolean): McpUiHostContext => ({
  theme: dark ? "dark" : "light",
  displayMode: "inline",
  containerDimensions: { maxHeight: 6000 },
  styles: {
    variables: {
      "--color-background-primary": dark ? "#1b2022" : "#ffffff",
      "--color-text-primary": dark ? "#edf0f1" : "#15181a",
      "--color-text-secondary": dark ? "#a6b0b4" : "#4b5357",
      "--font-sans": `"Familjen Grotesk Variable", ui-sans-serif, system-ui, sans-serif`,
    } as NonNullable<NonNullable<McpUiHostContext["styles"]>["variables"]>,
    css: { fonts: `@font-face{font-family:"Familjen Grotesk Variable";font-weight:400 700;src:url(${font}) format("woff2")}` },
  },
});

export function Page() {
  const [theme, setTheme] = useState<Theme>(chosen);
  const [at, setAt] = useState<Scene["id"]>("sort");
  const [round, setRound] = useState(0);
  const [menu, setMenu] = useState(false);
  const dark = useNight() ? theme !== "light" : theme === "dark";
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
            <h1 className="mark-sub">Claude proposes many changes as one list. You edit it and sign it, and only what you signed is done.</h1>
          </div>
          <nav aria-label="What to ask">
            <ol className="convos">
              {SCENES.map((s) => (
                <li key={s.id}>
                  <button type="button" className="convo" aria-current={s.id === at ? "page" : undefined} onClick={() => setAt(s.id)}>{s.name}</button>
                </li>
              ))}
            </ol>
          </nav>
          <div className="settings" id="settings" data-open={menu}>
            <nav className="links" aria-label="Project">
              <a href={homeUrl()}>Home</a>
              <a href={docsUrl()}>Docs</a>
              <a href={SOURCE}>Source</a>
            </nav>
            <Segmented label="Theme" value={theme} options={[["light", "Light"], ["dark", "Dark"], ["system", "Auto"]]} onChange={(next, from) => reveal(from, () => { keep(next); flushSync(() => setTheme(next)); })} />
          </div>
        </aside>
        <Try key={`${at}${round}`} scene={SCENES.find((s) => s.id === at)!} dark={dark} onAgain={() => setRound((n) => n + 1)} />
      </div>
    </ParergonProvider>
  );
}

function Try({ scene, dark, onAgain }: { readonly scene: Scene; readonly dark: boolean; readonly onAgain: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const chat = useRef<Chat>(undefined);
  const [issues, setIssues] = useState<readonly Issue[]>([]);
  const [first, setFirst] = useState<readonly Issue[]>([]);
  const [told, setTold] = useState("");
  const [shown, setShown] = useState(false);
  const [wrong, setWrong] = useState("");
  const { input, said } = recorded[scene.id];
  const look = useMemo(() => looks(dark), [dark]);
  const latest = useRef(look);
  const changed = useMemo(() => changes(issues, first), [issues, first]);
  useEffect(() => { latest.current = look; chat.current?.look(look); }, [look]);
  useEffect(() => {
    let gone = false;
    let mine: Chat | undefined;
    void (async () => {
      try {
        mine = await (await engine).open(input, { issues: (all) => { if (gone) return; setIssues(all); setFirst((was) => (was.length ? was : all)); }, told: (t) => !gone && setTold(t) });
        if (gone) return mine.end();
        chat.current = mine;
        await mine.show(frame.current!, latest.current);
        if (!gone) setShown(true);
      } catch (e) {
        if (!gone) setWrong(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => { gone = true; mine?.end(); };
  }, [input]);
  return (
    <main className="main try" id="try">
      <div className="log">
        <div className="try-inner">
          <article className="frame try-chat" aria-label={scene.question}>
            <h2 className="ask">{scene.question}</h2>
            <iframe ref={frame} className="list" title="The list to edit and sign" sandbox="allow-scripts" allow="clipboard-write" data-shown={shown || undefined} />
            {wrong ? <p role="alert">The list could not be opened. {wrong}</p> : null}
            <div className="said"><ParergonMessage message={said} mode="markdown" /></div>
            {told ? <details className="told"><summary>What Claude is told</summary><p>{told}</p></details> : null}
          </article>
          <Repository issues={issues} first={first} changed={changed} scene={scene} proposed={input.changes.map((c) => c.issue)} onMeddle={() => void chat.current?.meddle(scene.other, "needs-info")} ready={shown} over={!!told} />
        </div>
        <p className="note try-note">
          The repository is made up. {recorded.model} wrote the proposal and the answer on {new Date(recorded.on).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}, recorded once. Everything else runs in this page, with the same code as the extension for Claude Desktop. <button type="button" className="again" onClick={onAgain}>Start again</button>
        </p>
      </div>
      <a className="glance" href="#repo"><span>{count(changed, issues.length)}</span> See the repository</a>
    </main>
  );
}

const chips = (i: Issue) => [...(i.state === "OPEN" ? [] : [i.state_reason === "not_planned" ? "Closed as not planned" : "Closed as completed"]), ...i.labels];

const count = (changed: ReadonlySet<number>, all: number) => (changed.size ? `${changed.size} of ${all} issues changed` : `${all} issues, none changed`);
function changes(issues: readonly Issue[], first: readonly Issue[]): ReadonlySet<number> {
  const sorted = (i: Issue | undefined) => JSON.stringify(i && [...chips(i)].sort());
  const was = new Map(first.map((i) => [i.number, sorted(i)]));
  return new Set(issues.filter((i) => sorted(i) !== was.get(i.number)).map((i) => i.number));
}

function Repository({ issues, first, changed, scene, proposed, onMeddle, ready, over }: { readonly issues: readonly Issue[]; readonly first: readonly Issue[]; readonly changed: ReadonlySet<number>; readonly scene: Scene; readonly proposed: readonly number[]; readonly onMeddle: () => void; readonly ready: boolean; readonly over: boolean }) {
  const [met, setMet] = useState(false);
  const was = new Map(first.map((i) => [i.number, chips(i)]));
  const rank = new Map(proposed.map((n, k) => [n, k]));
  const rows = [...issues].sort((a, b) => (rank.get(a.number) ?? 99) - (rank.get(b.number) ?? 99) || b.number - a.number);
  return (
    <section className="repo" aria-labelledby="repo">
      <header>
        <h2 id="repo">{REPO}</h2>
        <p role="status">{count(changed, issues.length)}</p>
      </header>
      <ul tabIndex={0} aria-label="Issues in the repository">
        {rows.map((i) => (
          <li key={i.number} data-changed={changed.has(i.number) || undefined}>
            <h3><span>#{i.number}</span> {i.title}</h3>
            <div className="tags">{chips(i).length ? chips(i).map((l) => <span key={l} className="tag" data-new={!was.get(i.number)?.includes(l) || undefined}>{l}</span>) : <span className="none">No labels</span>}</div>
          </li>
        ))}
      </ul>
      <footer>
        <button type="button" className="go" disabled={!ready || met || over} onClick={() => { setMet(true); onMeddle(); }}>Change #{scene.other} as a teammate</button>
        <p>{met && over ? `Review saw your change to #${scene.other} and left that issue alone.` : met ? `#${scene.other} now has “needs-info”. Sign the list and see what happens to it.` : over ? "Start again to see what Review does when somebody changes an issue before you sign." : "Do this before you sign, to see what Review does when somebody was faster."}</p>
      </footer>
    </section>
  );
}
