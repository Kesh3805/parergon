import { ParergonMessage } from "@parergon/react";
import { describeData, tidy } from "@parergon/react/describe";
import "@parergon/react/styles.css";
import { useMemo, useState, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { LedgerAnswer } from "./ledger.adapter.tsx";
import { MeadowAnswer } from "./meadow.adapter.tsx";
import "./page.css";
import { results, type Tool } from "./results.ts";

type Draw = ComponentType<{ message: string; data: object; descriptors: ReturnType<typeof describeData> }>;
const designs: Record<string, Draw> = { Meadow: MeadowAnswer, Ledger: LedgerAnswer, Parergon: ParergonMessage };
const tools = Object.keys(results) as Tool[];

const Choice = <T extends string>({ label, all, now, pick }: { label: string; all: readonly T[]; now: T | undefined; pick: (one: T) => void }) => (
  <div className="choice" role="group" aria-label={label}>
    {all.map((one) => <button key={one} type="button" aria-pressed={one === now} onClick={() => pick(one)}>{one}</button>)}
  </div>
);

function App() {
  const [design, setDesign] = useState("Meadow");
  const [tool, setTool] = useState<Tool>("Invoices");
  const [own, setOwn] = useState<string>();
  const read = useMemo(() => {
    if (own === undefined) return results[tool];
    try {
      const data: unknown = JSON.parse(own);
      return typeof data === "object" && data !== null ? { question: "Your own result", words: "", data } : undefined;
    } catch {
      return undefined;
    }
  }, [own, tool]);
  // The whole of what the app says about a result. It is the same for every tool and every design.
  const { data, descriptors } = useMemo(() => {
    const { data } = tidy(read?.data ?? {});
    return { data: data as object, descriptors: describeData(data) };
  }, [read]);
  const Answer = designs[design]!;
  return (
    <main>
      <header>
        <h1>One answer, three design systems</h1>
        <p>No tool here has a component of its own. Change the design, the tool, or the data.</p>
        <Choice label="Design" all={Object.keys(designs)} now={design} pick={setDesign} />
      </header>
      <div className="room" data-design={design}>
        <article aria-label="Answer">
          {read ? <h2>{read.question}</h2> : <h2>That is not JSON yet</h2>}
          {read ? <Answer message={read.words} data={data} descriptors={descriptors} /> : null}
        </article>
        <aside>
          <Choice label="Tool" all={tools} now={own === undefined ? tool : undefined} pick={(one) => { setTool(one); setOwn(undefined); }} />
          <label htmlFor="json">What the tool returned. Paste your own.</label>
          <textarea id="json" spellCheck={false} value={own ?? JSON.stringify(results[tool].data, null, 2)} onChange={(e) => setOwn(e.target.value)} />
        </aside>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
