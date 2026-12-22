/** The first screen's answer: a question, an answer to change, and follow-ups that grow it. */
import { createEngineStore, defaultCatalog, defineComponent, ParergonMessage, registryFromCatalog, s, type ComponentRenderProps, type EngineStore } from "@parergon/react";
import { businessCatalog } from "@parergon/react/packs";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ANSWER, ASKS, patchFor, planFor, QUESTION, RANGE, SAID, type Ask } from "./plan";

const money = (n: number) => `${n < 0 ? "\u2212" : ""}$${Math.abs(Math.round(n)).toLocaleString("en-US")}`;
const months = (n: number) => `${n} ${n === 1 ? "month" : "months"}`;
const written = (n: number, unit: string) => (unit === "USD" ? money(n) : months(n));

/* A number to change, which says whose it is ------------------------------------------ */

interface AssumptionProps {
  readonly label: string;
  readonly stateKey: string;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly defaultValue: number;
  readonly unit: string;
}

const Assumption = defineComponent<AssumptionProps>({
  definition: {
    type: "Assumption",
    role: "interactive",
    props: s.object({ label: s.string(), stateKey: s.string(), min: s.number(), max: s.number(), step: s.number().optional(), defaultValue: s.number(), unit: s.string() }),
    bindable: ["defaultValue"],
    a11y: { nameProp: "label" },
  },
  component: ({ props: p, state, node, idPrefix }) => {
    const now = state.get(p.stateKey);
    const value = typeof now === "number" ? now : p.defaultValue;
    const at = (n: number) => `${((n - p.min) / (p.max - p.min)) * 100}%`;
    // The engine knows which it is: a figure bound to the question, or one the plan typed.
    const yours = node.bindings.some((b) => b.propPointer === "/defaultValue");
    const changed = value !== p.defaultValue;
    const whose = changed ? "set" : yours ? "said" : "guess";
    return (
      <div className="assume" data-whose={whose}>
        <div className="assume-head">
          <label htmlFor={`${idPrefix}-r`}>{p.label}</label>
          <output htmlFor={`${idPrefix}-r`} aria-hidden="true">
            {written(value, p.unit)}
          </output>
        </div>
        <input
          id={`${idPrefix}-r`}
          type="range"
          min={p.min}
          max={p.max}
          step={p.step ?? 1}
          value={value}
          aria-valuetext={written(value, p.unit)}
          aria-describedby={`${idPrefix}-w`}
          style={{ "--at": at(value), "--was": at(p.defaultValue) } as CSSProperties}
          onChange={(e) => state.set(p.stateKey, Number(e.target.value))}
        />
        <div className="assume-foot">
          <span id={`${idPrefix}-w`} className="whose">
            {{ set: "You set this", said: "You said", guess: "My guess" }[whose]}
          </span>
          {changed ? (
            <button type="button" onClick={() => {
                // This button goes, so the slider it belongs to takes the focus.
                document.getElementById(`${idPrefix}-r`)?.focus();
                state.set(p.stateKey, p.defaultValue);
              }}>
              Back to {written(p.defaultValue, p.unit)}
            </button>
          ) : null}
        </div>
      </div>
    );
  },
});

/** The rest come from the sums and the sliders. A plan that types one itself is not drawn: the figure would carry no mark. */
function pointed(node: ComponentRenderProps["node"], keys: readonly string[]) {
  if (keys.some((key) => typeof node.source.props[key] === "number")) throw new Error("A figure here must point at a sum or a slider");
}

/* The answer, and the savings it rests on ---------------------------------------------- */

interface RunwayProps {
  readonly saved: number;
  readonly net: number;
  readonly off: number;
  readonly search: number;
  readonly left: number;
}
const BOUND = ["saved", "net", "off", "search", "left"] as const;

function verdict({ saved, net, left }: RunwayProps) {
  if (net < 0) return "Yes, and you'd still be saving.";
  if (net === 0) return "Yes, and your savings stay whole.";
  if (left < 0) return `No, it runs out in month ${Math.floor(saved / net) + 1}.`;
  return left === 0 ? "Yes, to the last dollar." : `Yes, with ${money(left)} to spare.`;
}

const Runway = defineComponent<RunwayProps>({
  definition: { type: "Runway", role: "data", props: s.object({ saved: s.number(), net: s.number(), off: s.number(), search: s.number(), left: s.number() }), bindable: [...BOUND], requiresBinding: ["saved"] },
  component: ({ props: p, node }) => {
    pointed(node, BOUND);
    const all = Math.max(p.off + p.search, 1);
    const top = Math.max(p.saved, p.left);
    const low = Math.min(0, p.left);
    const y = (n: number) => 100 - ((n - low) / (top - low)) * 100;
    const x = (m: number) => (m / all) * 100;
    // Where it reaches nothing, if it does before the end.
    const out = p.left < 0 ? x(p.saved / p.net) : 100;
    const said = verdict(p);
    return (
      <section className="runway" data-short={p.left < 0 || undefined}>
        <h2 className="runway-said" aria-live="polite">
          {said}
        </h2>
        <p className="runway-why">
          {p.net > 0 ? `${money(p.saved)} has to last ${months(p.off + p.search)} at ${money(p.net)} a month.` : `One client covers all of it for ${months(p.off + p.search)}.`}
        </p>
        <div className="runway-plot" role="img" aria-label={`Savings go from ${money(p.saved)} to ${money(p.left)} over ${months(p.off + p.search)}.`}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <rect className="phase" x={x(p.off)} y="0" width={100 - x(p.off)} height="100" />
            <polygon className="has" points={`0,${y(0)} 0,${y(p.saved)} ${out},${y(Math.max(p.left, 0))} ${out},${y(0)}`} />
            {p.left < 0 ? <polygon className="lacks" points={`${out},${y(0)} 100,${y(p.left)} 100,${y(0)}`} /> : null}
            <line className="nil" x1="0" x2="100" y1={y(0)} y2={y(0)} />
            <line className="has-line" x1="0" y1={y(p.saved)} x2={out} y2={y(Math.max(p.left, 0))} />
            {p.left < 0 ? <line className="lacks-line" x1={out} y1={y(0)} x2="100" y2={y(p.left)} /> : null}
          </svg>
          <i className="runway-end" style={{ top: `${y(p.left)}%` }} />
        </div>
        <div className="runway-axis" aria-hidden="true">
          <span>{months(p.off)} off</span>
          {p.search > 0 ? <span>{p.search} to find work</span> : null}
        </div>
      </section>
    );
  },
});

/* How far each number can move --------------------------------------------------------- */

interface LimitsProps {
  readonly saved: number;
  readonly net: number;
  readonly spend: number;
  readonly cover: number;
  readonly off: number;
  readonly search: number;
  readonly client?: number;
}
const MOVES = ["saved", "net", "spend", "cover", "off", "search", "client"] as const;

/** Each number at its own limit, with the rest left as they are, the closest first. */
export function limitsOf(p: LimitsProps) {
  const all = p.off + p.search;
  const spare = all > 0 ? p.saved / all - p.net : Infinity;
  const lasts = p.net > 0 ? Math.floor(p.saved / p.net) : Infinity;
  const ceiling = (label: string, key: keyof typeof RANGE, now: number, limit: number, unit: string) => ({ label, unit, limit: Math.floor(limit), floor: false, room: Math.abs(limit - now) / Math.max(now, 1), possible: limit >= RANGE[key].min });
  const pay = p.client === undefined ? 0 : Math.ceil(Math.max(p.client - spare, 0));
  const rows = [ceiling("Spending", "spend", p.spend, p.spend + spare, "USD"), ceiling("Health cover", "cover", p.cover, p.cover + spare, "USD"), ceiling("Time off", "off", p.off, lasts - p.search, "months"), ceiling("Finding work", "search", p.search, lasts - p.off, "months")];
  if (p.client !== undefined) rows.push({ label: "One client", unit: "USD", limit: pay, floor: true, room: Math.min(Math.abs(spare) / Math.max(p.client, 1), 1), possible: pay <= RANGE.client.max });
  return { holds: spare >= 0, rows: rows.sort((a, b) => Number(b.possible) - Number(a.possible) || a.room - b.room) };
}

const Limits = defineComponent<LimitsProps>({
  definition: { type: "Limits", role: "data", props: s.object({ saved: s.number(), net: s.number(), spend: s.number(), cover: s.number(), off: s.number(), search: s.number(), client: s.number().optional() }), bindable: [...MOVES], requiresBinding: ["saved"] },
  component: ({ props: p, node, idPrefix }) => {
    pointed(node, MOVES);
    const { holds, rows } = limitsOf(p);
    return (
      <section className="limits" aria-labelledby={`${idPrefix}-h`}>
        <h3 id={`${idPrefix}-h`}>{holds ? "It still works if" : "It would work if"}</h3>
        <ul>
          {rows.map((r) => (
            <li key={r.label} data-off={!r.possible || undefined}>
              <span>{r.label}</span>
              <b>{!r.possible ? "can't fix it alone" : r.limit === Infinity ? "as long as you like" : r.floor ? (r.limit === 0 ? "nothing at all" : `${written(r.limit, r.unit)} or more`) : `${written(r.limit, r.unit)} or less`}</b>
            </li>
          ))}
        </ul>
      </section>
    );
  },
});

/* The conversation --------------------------------------------------------------------- */

/** Everything this page can draw: the built-in parts, the business cards, and three of its own. */
export const registry = { ...defaultCatalog, ...businessCatalog, Assumption, Runway, Limits };

function begin(): EngineStore {
  const store = createEngineStore({ registry: registryFromCatalog(registry) });
  store.setMessage({ id: ANSWER, status: "complete", data: SAID, parts: [{ type: "surface", id: ANSWER, surface: { id: ANSWER, revision: 0, rootId: "answer", nodes: planFor([]) } }] });
  return store;
}

export function Scenario({ asked, onAsk }: { readonly asked: readonly Ask[]; readonly onAsk: (asked: readonly Ask[]) => void }) {
  const [turn, setTurn] = useState(0);
  const store = useMemo(begin, [turn]);
  const talk = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  // The button pressed is gone, so the answer it changed takes the focus, and its verdict comes back into view.
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    answer.current?.focus({ preventScroll: true });
    const last = talk.current?.querySelector(".asked .ask:last-child");
    if (last && last.getBoundingClientRect().top < 0) last.scrollIntoView({ block: "start" });
  }, [asked, turn]);
  const ask = (next: Ask) => {
    pressed.current = true;
    store.revise(ANSWER, { surfaceId: ANSWER, baseRevision: asked.length, ops: patchFor(asked, next) });
    onAsk([...asked, next]);
  };
  return (
    <div className="talk" ref={talk}>
      <div className="asked" role="log" aria-label="Your questions">
        {[QUESTION, ...asked.map((a) => ASKS[a])].map((q) => (
          <p key={q} className="ask">
            {q}
          </p>
        ))}
      </div>
      <div className="work" ref={answer} tabIndex={-1} role="group" aria-label="The answer">
        <ParergonMessage key={turn} store={store} messageId={ANSWER} mode="planned" />
      </div>
      <div className="next" role="group" aria-label="Ask a follow-up">
        {(Object.keys(ASKS) as Ask[])
          .filter((a) => !asked.includes(a))
          .map((a) => (
            <button key={a} type="button" onClick={() => ask(a)}>
              {ASKS[a]}
            </button>
          ))}
        <button
          type="button"
          className="again"
          onClick={() => {
            pressed.current = true;
            onAsk([]);
            setTurn((t) => t + 1);
          }}
        >
          Start again
        </button>
      </div>
    </div>
  );
}
