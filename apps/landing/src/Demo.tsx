/** One answer that grows by follow-ups, and what this page can draw. */
import { createEngineStore, defaultCatalog, ParergonMessage, registryFromCatalog, type EngineStore } from "@parergon/react";
import { businessCatalog } from "@parergon/react/packs";
import { useMemo, useRef, useState } from "react";
import { NEXT, patchFor, planFor, sales, type Next } from "./asks";
import { Json } from "./Json";

/** Everything this page can draw. */
export const registry = { ...defaultCatalog, ...businessCatalog };
const engine = registryFromCatalog(registry);
const ID = "answer";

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
