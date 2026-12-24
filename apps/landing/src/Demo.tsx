/** The first screen: ask something, watch the answer arrive, and see it as text, as an interface or as what was sent. */
import { createEngineStore, defaultCatalog, ParergonMessage, registryFromCatalog, type EngineStore, type StreamEvent } from "@parergon/react";
import { businessCatalog } from "@parergon/react/packs";
import { useEffect, useMemo, useRef, useState } from "react";
import { ANSWERS, NEXT, patchFor, planFor, sales, type Answer, type Asked, type Next } from "./asks";
import { Json } from "./Json";

/** Everything this page can draw. */
export const registry = { ...defaultCatalog, ...businessCatalog };
const engine = registryFromCatalog(registry);
const ID = "answer";

/** The answer as a server would stream it: the data, the words a few at a time, then the plan. */
function eventsOf(answer: Answer, words: string, plan: boolean): StreamEvent[] {
  const parts: object[] = [
    { type: "message.start", data: answer.data },
    ...(words.match(/(?:\S+\s*){1,3}/g) ?? []).map((delta) => ({ type: "text.delta", partId: "words", delta })),
    ...(plan && answer.nodes ? [{ type: "surface.snapshot", surface: { id: "plan", revision: 0, rootId: "root", nodes: answer.nodes } }] : []),
    { type: "message.end" },
  ];
  return parts.map((part, seq) => ({ v: 1, messageId: ID, streamId: "page", seq, ...part }) as StreamEvent);
}

const VIEWS = { text: "Plain text", ui: "Parergon", json: "JSON" };
type View = keyof typeof VIEWS;

export function Demo() {
  const [asked, setAsked] = useState<Asked>("sales");
  const [view, setView] = useState<View>("ui");
  // The first answer is whole when the page opens. One that is asked for arrives.
  const [turn, setTurn] = useState(0);
  const answer: Answer = ANSWERS[asked];
  const run = useMemo(() => {
    const make = (words: string, plan: boolean) => ({ store: createEngineStore({ registry: engine }), events: eventsOf(answer, words, plan) });
    const both = { ui: make(answer.words, true), text: make(`${answer.words}\n\n${answer.text}`, false) };
    if (turn === 0) for (const { store, events } of Object.values(both)) store.dispatch(events);
    return both;
  }, [answer, turn]);
  useEffect(() => {
    if (turn === 0) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stops = Object.values(run).map(({ store, events }) => {
      if (still) return void store.dispatch(events);
      let i = 0;
      // Both take about the same time, however long the words are.
      const timer = setInterval(() => (i < events.length ? store.dispatch([events[i++]!]) : clearInterval(timer)), Math.min(60, 1100 / events.length));
      return () => clearInterval(timer);
    });
    return () => stops.forEach((stop) => stop?.());
  }, [run, turn]);

  return (
    <div className="talk">
      <div className="asks" role="group" aria-label="Ask something">
        {(Object.keys(ANSWERS) as Asked[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === asked}
            onClick={() => {
              setAsked(key);
              setTurn((t) => t + 1);
            }}
          >
            {ANSWERS[key].question}
          </button>
        ))}
      </div>
      <div className="work" role="group" aria-label="The answer">
        <h2 className="sr">The answer</h2>
        <div className="switch" role="group" aria-label="Show the answer as">
          {(Object.keys(VIEWS) as View[]).map((key) => (
            <button key={key} type="button" aria-pressed={key === view} onClick={() => setView(key)}>
              {VIEWS[key]}
            </button>
          ))}
        </div>
        <div className="shown" key={view} data-view={view}>
          {view === "json" ? (
            <Json label="This answer as JSON" value={answer.nodes ? { text: answer.words, plan: answer.nodes } : { message: answer.words, data: answer.data, descriptors: answer.says }} />
          ) : (
            <ParergonMessage key={`${asked}${turn}`} store={run[view].store} messageId={ID} mode={view === "ui" ? "auto" : "markdown"} {...(answer.says ? { descriptors: answer.says } : {})} />
          )}
        </div>
        {view === "ui" ? <p className="by">{answer.nodes ? "This layout is a plan, as a model would write it." : "Parergon picked this layout from the data."} A sample answer, written ahead.</p> : null}
      </div>
    </div>
  );
}

/* Follow-ups --------------------------------------------------------------------------------- */

function begin(): EngineStore {
  const store = createEngineStore({ registry: engine });
  store.setMessage({ id: ID, status: "complete", data: sales, parts: [{ type: "surface", id: "plan", surface: { id: "plan", revision: 0, rootId: "root", nodes: planFor([]) } }] });
  return store;
}

/** One answer that two follow-ups grow, beside what the last one sent. */
export function FollowUp() {
  const [asked, setAsked] = useState<readonly Next[]>([]);
  const [turn, setTurn] = useState(0);
  const store = useMemo(begin, [turn]);
  const answer = useRef<HTMLDivElement>(null);
  const left = (Object.keys(NEXT) as Next[]).filter((n) => !asked.includes(n));
  const last = asked.at(-1);
  const sent = last ? patchFor(asked.slice(0, -1), last) : patchFor([], "compare");
  // The button pressed goes away, so the answer it changed takes the focus.
  const move = (next: readonly Next[]) => {
    setAsked(next);
    answer.current?.focus({ preventScroll: true });
  };
  return (
    <div className="pair grows">
      <div className="talk">
        <div className="live" ref={answer} tabIndex={-1} role="group" aria-label="The answer to follow up">
          <ParergonMessage key={turn} store={store} messageId={ID} mode="planned" />
        </div>
        <div className="next" role="group" aria-label="Ask a follow-up">
          {left.map((next) => (
            <button
              key={next}
              type="button"
              onClick={() => {
                store.revise(ID, { surfaceId: "plan", baseRevision: asked.length, ops: patchFor(asked, next) });
                move([...asked, next]);
              }}
            >
              {NEXT[next]}
            </button>
          ))}
          {last ? (
            <button
              type="button"
              className="again"
              onClick={() => {
                setTurn((t) => t + 1);
                move([]);
              }}
            >
              Start again
            </button>
          ) : null}
        </div>
      </div>
      <figure>
        <figcaption>
          {last ? `“${NEXT[last]}” sent this` : `“${NEXT.compare}” will send this`}
          <small>Only the parts that change: {sent.map(({ node }) => node.id).join(" and ")}.</small>
        </figcaption>
        <Json label="What the follow-up sends" value={Object.fromEntries(sent.map(({ node }) => [node.id, node]))} />
      </figure>
    </div>
  );
}
