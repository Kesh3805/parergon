/**
 * The prompt for a catalog and your data, to take to any model, and a place to bring its reply back to. The
 * page calls no model: what is drawn here is what you paste, judged by the engine like anything else.
 */
import { defaultCatalog, ParergonMessage, ParergonProvider, type Catalog, type Theme } from "@parergon/react";
import { agentPacks, type AgentPack, type AgentPackName } from "@parergon/react/agents";
import { agentExamples } from "@parergon/react/agents/examples";
import { packs, suggest, type PackName } from "@parergon/react/packs";
import { packExamples } from "@parergon/react/packs/examples";
import { checkPlan, promptFor, questionFor, readPlan } from "@parergon/react/prompt";
import { useMemo, useState } from "react";
import { BrandPicker, brandOf, type BrandId } from "./brand.js";
import { CopyButton } from "./dock.js";
import { JsonEditor } from "./editor.js";
import { everything } from "./everything.js";

type Source = PackName | `agent-${AgentPackName}` | "general" | "everything";
const PACKS = Object.entries(packs) as [PackName, (typeof packs)[PackName]][];
const AGENTS = Object.entries(agentPacks).map(([id, p]) => [`agent-${id}`, p] as [`agent-${AgentPackName}`, AgentPack]);
const PACK = Object.fromEntries<Pick<AgentPack, "own" | "catalog">>([...PACKS, ...AGENTS]);
const SAMPLES = { ...packExamples, ...agentExamples };
const catalogOf = (source: Source): Catalog => (source === "general" ? defaultCatalog : source === "everything" ? everything : PACK[source]!.catalog);

/** A question for each catalog's sample data, and the component that answers it. */
const ASKS: Record<Source, readonly [question: string, type: string]> = {
  general: ["How is revenue moving?", "LineChart"],
  everything: ["How is revenue moving?", "LineChart"],
  shop: ["Where is my parcel?", "Parcel"],
  travel: ["When do I fly?", "Flight"],
  money: ["Where did my money go?", "Budget"],
  support: ["Has anything been down?", "Uptime"],
  food: ["What can I cook tonight?", "Recipe"],
  health: ["How are my readings?", "Vitals"],
  property: ["What would this home cost me each month?", "Loan"],
  learning: ["Test me on this.", "Quiz"],
  sales: ["What is in the pipeline?", "Pipeline"],
  events: ["Where do I sit?", "Pass"],
  team: ["Who works on Monday?", "Rota"],
  "agent-research": ["Which cloud is cheapest for this, and how sure are you?", "Brief"],
  "agent-work": ["How far is the move to the new database?", "TaskPlan"],
  "agent-approvals": ["What needs my approval?", "Approval"],
  "agent-automations": ["What happened this morning?", "EventFeed"],
  "agent-memory": ["What do you remember about me?", "Memory"],
  "agent-files": ["Where is the supplier report?", "Artifact"],
};
const GENERAL = { sales: [["2026-01", 41200, 310], ["2026-02", 39800, 296], ["2026-03", 45500, 342], ["2026-04", 47100, 351]].map(([month, revenue, orders]) => ({ month, revenue, orders })), regions: [{ name: "North", revenue: 81200 }, { name: "South", revenue: 52900 }, { name: "West", revenue: 39500 }] };
/** The reader's own date, as a model should be told it. */
const TODAY = new Date().toLocaleDateString("en-CA");
const key = (type: string) => type.charAt(0).toLowerCase() + type.slice(1);
const sampleData = (source: Source): string => JSON.stringify(source === "general" || source === "everything" ? GENERAL : Object.fromEntries(PACK[source]!.own.map((type) => [key(type), SAMPLES[type]!.data["it"]])), null, 2);

function parse(text: string): { ok: true; data: unknown } | { ok: false } {
  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

export function PromptPage({ theme, brand, onBrand }: { theme: Theme; brand: BrandId; onBrand: (b: BrandId) => void }) {
  const branded = brandOf(brand);
  const [source, setSource] = useState<Source>("shop");
  const [question, setQuestion] = useState(ASKS.shop[0]);
  const [json, setJson] = useState(() => sampleData("shop"));
  // Broken JSON keeps the last data that could be read.
  const [data, setData] = useState<unknown>(() => JSON.parse(sampleData("shop")));
  const [broken, setBroken] = useState(false);
  const [part, setPart] = useState<"system" | "question">("system");
  const [reply, setReply] = useState("");

  const catalog = catalogOf(source);
  const system = useMemo(() => promptFor(catalog), [catalog]);
  const asked = useMemo(() => questionFor({ question: question.trim() || "…", data, today: TODAY }), [question, data]);
  const text = part === "system" ? system : asked;

  const edit = (next: string) => {
    setJson(next);
    const read = parse(next);
    setBroken(!read.ok);
    if (read.ok) setData(read.data);
  };
  const choose = (next: Source) => {
    // Data and a question you wrote are yours, and stay.
    if (json === sampleData(source)) edit(sampleData(next));
    if (question === ASKS[source][0]) setQuestion(ASKS[next][0]);
    setSource(next);
  };

  const judged = useMemo(() => {
    if (reply.trim() === "") return undefined;
    const plan = readPlan(reply);
    if (!plan.ok) return { problems: [plan.problem] };
    return { text: plan.text, surface: plan.surface, problems: plan.surface ? checkPlan(plan.surface, catalog, { data }) : [] };
  }, [reply, catalog, data]);
  const message = useMemo(
    () =>
      judged && {
        id: "pasted",
        status: "complete" as const,
        parts: [...(judged.text ? [{ type: "text" as const, id: "text", text: judged.text }] : []), ...(judged.surface ? [{ type: "surface" as const, id: "main", surface: judged.surface }] : [])],
      },
    [judged],
  );
  const bad = (judged?.problems.length ?? 0) > 0;
  const sample = () => {
    const fits = suggest(data, catalog, 20);
    const first = (question === ASKS[source][0] ? fits.find((x) => x.type === ASKS[source][1]) : undefined) ?? fits[0];
    setReply(JSON.stringify(first ? { text: "Here it is.", show: first.node } : { text: "The data does not say." }, null, 2));
  };

  return (
    <article className="catalog-page prompt-page" aria-labelledby="prompt-title">
      <header className="catalog-head">
        <h2 id="prompt-title">Prompt</h2>
        <p>What to tell a model so that it answers with these components. Take it to any model, then paste the reply here to see what your reader would.</p>
      </header>

      <section className="catalog-block" aria-labelledby="prompt-ask">
        <div className="block-head">
          <h3 id="prompt-ask">Question</h3>
          <span className="spacer" />
          <label className="brand-picker" htmlFor="prompt-catalog">
            <span>Catalog</span>
            <select id="prompt-catalog" value={source} onChange={(e) => choose(e.target.value as Source)}>
              <option value="general">Built in</option>
              <optgroup label="Business">
                {PACKS.map(([id, p]) => (
                  <option key={id} value={id}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Agents">
                {AGENTS.map(([id, p]) => (
                  <option key={id} value={id}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
              <option value="everything">Everything</option>
            </select>
          </label>
        </div>
        <input className="prompt-input" type="text" value={question} onChange={(e) => setQuestion(e.target.value)} aria-labelledby="prompt-ask" />
      </section>

      <section className="catalog-block" aria-labelledby="prompt-data">
        <div className="block-head">
          <h3 id="prompt-data">Your data</h3>
          <span className={broken ? "bad" : "quiet"} role="status">
            {broken ? "Not valid JSON, so the last version is used." : "It stays in this page. The prompt says only what it is called."}
          </span>
        </div>
        <div className="catalog-spec">
          <JsonEditor value={json} onChange={edit} label="Your data" />
        </div>
      </section>

      <section className="catalog-block" aria-labelledby="prompt-reply">
        <div className="block-head">
          <h3 id="prompt-reply">Reply</h3>
          {judged ? <span className={bad ? "validity bad" : "validity ok"} role="status">{bad ? "Needs another try" : "Accepted"}</span> : null}
          <span className="spacer" />
          <BrandPicker id="prompt-brand" value={brand} onChange={onBrand} />
          <button type="button" className="meta-btn" onClick={sample} title="A reply put together from your data by fixed rules, not by a model">
            Use a sample
          </button>
        </div>
        <textarea className="prompt-input" rows={5} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Paste what the model said" aria-labelledby="prompt-reply" spellCheck={false} />
        {judged?.problems.length ? (
          <ul className="catalog-diags" aria-label="What to tell the model">
            {judged.problems.map((p) => (
              <li key={p} data-severity="error">{p}</li>
            ))}
          </ul>
        ) : null}
        {message && message.parts.length > 0 ? (
          <div className="catalog-stage" data-state={bad ? "refused" : undefined}>
            <ParergonProvider registry={catalog} key={`${source}:${reply}`} theme={theme} {...(branded ? { brand: branded } : {})}>
              <ParergonMessage message={message as never} data={data as never} mode="planned" />
            </ParergonProvider>
          </div>
        ) : null}
      </section>

      <section className="catalog-block catalog-source" aria-labelledby="prompt-text">
        <div className="block-head">
          <h3 id="prompt-text">To send</h3>
          <div className="seg" role="group" aria-label="Part of the prompt">
            <button type="button" aria-pressed={part === "system"} onClick={() => setPart("system")} title="The same for every question. Send it as the system prompt.">
              Rules
            </button>
            <button type="button" aria-pressed={part === "question"} onClick={() => setPart("question")} title="Your data's names and kinds, and the question">
              Question
            </button>
          </div>
          <span className="spacer" />
          <span className="prompt-copy">
            <CopyButton text={`${system}\n${asked}\n`} label="Copy both" />
          </span>
        </div>
        <div className="catalog-spec">
          <pre className="json code-out prompt-out" tabIndex={0} role="region" aria-label="Prompt text">
            {text}
          </pre>
        </div>
        <p className="catalog-note">
          {(system.length + asked.length).toLocaleString("en-US")} characters in all. From <code>promptFor</code> and <code>questionFor</code> in @parergon/react/prompt.
        </p>
      </section>
    </article>
  );
}
