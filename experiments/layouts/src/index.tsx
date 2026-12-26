/** Every question, with the answer Parergon gave before ADR-057 and the one it gives now, each drawn for real in a frame of its own. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { questions } from "./questions.ts";
import "./index.css";

const WIDTHS = [390, 768, 1440] as const;
type Width = (typeof WIDTHS)[number];
type Theme = "light" | "dark";

function Pick<T extends string | number>({ label, name, options, value, onPick, say = String }: { label: string; name: string; options: readonly T[]; value: T; onPick: (value: T) => void; say?: (value: T) => string }) {
  return (
    <fieldset className="pick">
      <legend>{label}</legend>
      {options.map((o) => (
        <label key={o}>
          <input type="radio" name={name} checked={o === value} onChange={() => onPick(o)} />
          <span>{say(o)}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Drawn at its own width, then scaled down to the room there is. It is as tall as its answer. */
function Answer({ which, id, ask, width, theme }: { which: "before" | "after"; id: string; ask: string; width: Width; theme: Theme }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [room, setRoom] = useState(0);
  const [height, setHeight] = useState(320);
  useEffect(() => {
    const seen = new ResizeObserver(([entry]) => setRoom(entry!.contentRect.width));
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);
  const inside = useRef<ResizeObserver>(null);
  useEffect(() => () => inside.current?.disconnect(), []);
  const loaded = () => {
    const root = frame.current?.contentDocument?.getElementById("root");
    inside.current?.disconnect();
    if (!root) return;
    inside.current = new ResizeObserver(() => setHeight(Math.ceil(root.getBoundingClientRect().height)));
    inside.current.observe(root);
  };
  const scale = room ? Math.min(1, room / width) : 1;
  return (
    <figure>
      <figcaption>{which === "before" ? "Before" : "Now"}</figcaption>
      <div ref={box} className="room">
        <div className="frame" style={{ width: width * scale, height: height * scale }}>
          <iframe ref={frame} loading="lazy" title={`${which === "before" ? "Before" : "Now"}: ${ask}`} src={`${which}.html?q=${id}&theme=${theme}`} onLoad={loaded} style={{ width, height, transform: `scale(${scale})` }} />
        </div>
      </div>
    </figure>
  );
}

function Page() {
  const [theme, setTheme] = useState<Theme>(document.documentElement.dataset["theme"] === "dark" ? "dark" : "light");
  const [width, setWidth] = useState<Width>(innerWidth < 700 ? 390 : 768);
  useEffect(() => void (document.documentElement.dataset["theme"] = theme), [theme]);
  return (
    <>
      <header>
        <h1>The same answers, laid out before and now</h1>
        <p>{questions.length} ordinary questions. Each answer is the same words and the same data, drawn by Parergon with no layout written by hand. The figures are samples.</p>
      </header>
      <section className="bar" aria-label="View">
        <Pick label="Screen" name="width" options={WIDTHS} value={width} onPick={setWidth} say={(w) => `${w} px`} />
        <Pick label="Theme" name="theme" options={["light", "dark"] as const} value={theme} onPick={setTheme} say={(t) => (t === "light" ? "Light" : "Dark")} />
      </section>
      <main style={{ "--width": `${width}px` } as CSSProperties} data-width={width}>
        {questions.map((q) => (
          <section key={q.id} aria-labelledby={q.id}>
            <h2 id={q.id}>{q.ask}</h2>
            <div className="two">
              <Answer which="before" id={q.id} ask={q.ask} width={width} theme={theme} />
              <Answer which="after" id={q.id} ask={q.ask} width={width} theme={theme} />
            </div>
          </section>
        ))}
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Page />);
