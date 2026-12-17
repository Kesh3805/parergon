/**
 * The Catalog space (PRD §12): every registered component, its contract as the engine enforces
 * it, its props as its schema declares them, and a live example rendered through the engine.
 */
import type { Diagnostic } from "@parergon/core";
import { ParergonMessage, ParergonProvider, type HostAction, type Theme } from "@parergon/react";
import { everything, GROUPS } from "./everything.js";
import { extraCatalog } from "@parergon/react/extras";
import { agentCatalog, agentPacks } from "@parergon/react/agents";
import { businessCatalog, packs } from "@parergon/react/packs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BrandPicker, brandOf, type BrandId } from "./brand.js";
import { childrenLabel, list, propRows, ROLES, type Definition } from "./contract.js";
import { JsonEditor } from "./editor.js";
import { causes } from "./hints.js";
import { PromptPage } from "./prompt.js";
import { FIXTURES, fixtureMessage, fixtureSpec } from "./catalog-fixtures.js";

/** The page that writes a prompt. It is in the list and the links like a component, and has no definition. */
export const PROMPT = "Prompt";
const definitionOf = (type: string): Definition => everything[type]!.definition;
const PACKS = Object.entries(packs);
/** What a component will take only from your data. */
const needs = (type: string) => [...(definitionOf(type).requiresBinding ?? []), ...(definitionOf(type).requiresBindings ?? [])].join(", ");

export function Catalog({ theme, component, onPick, brand, onBrand }: { theme: Theme; component: string | undefined; onPick: (type: string) => void; brand: BrandId; onBrand: (b: BrandId) => void }) {
  const [query, setQuery] = useState("");
  // On a small screen the list is put away, so the component comes first.
  const [browsing, setBrowsing] = useState(false);
  // The app holds the choice, because links and the search palette change it too.
  const picked = component === PROMPT || (component && Object.hasOwn(everything, component)) ? component : "Kpi";
  const q = query.trim().toLowerCase();
  const groups = useMemo(
    () =>
      GROUPS.map((g) => ({
        ...g,
        types: g.types.filter((t) => !q || g.label.toLowerCase() === q || t.toLowerCase().includes(q) || (FIXTURES[t]?.use ?? "").toLowerCase().includes(q)),
      })).filter((g) => g.types.length > 0),
    [q],
  );
  const prompt = !q || "prompt model".includes(q);
  const flat = [...(prompt ? [PROMPT] : []), ...groups.flatMap((g) => g.types)];
  const listRef = useRef<HTMLDivElement>(null);
  // A component opened by link or from Search may be far down the list.
  useEffect(() => {
    listRef.current?.querySelector(`[data-type="${picked}"]`)?.scrollIntoView({ block: "nearest" });
  }, [picked, browsing]);
  const onListKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const i = flat.indexOf(picked);
    const next = flat[Math.max(0, Math.min(flat.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
    if (!next) return;
    onPick(next);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-type="${next}"]`)?.focus();
  };

  return (
    <div className="catalog">
      <nav className="catalog-nav" aria-label="Components" data-open={browsing || q !== "" || undefined}>
        <div className="catalog-search">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM14 14l-3.5-3.5" /></svg>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Filter ${Object.keys(everything).length} components`} aria-label="Filter components" />
          <button type="button" className="catalog-browse" aria-expanded={browsing || q !== ""} onClick={() => (setQuery(""), setBrowsing(!(browsing || q !== "")))}>
            {browsing || q !== "" ? "Close" : "Browse"}
          </button>
        </div>
        <div className="catalog-list" ref={listRef} onKeyDown={onListKey}>
          {prompt ? (
            <ul className="catalog-top">
              <li>
                <button type="button" data-type={PROMPT} aria-current={picked === PROMPT ? "true" : undefined} tabIndex={picked === PROMPT || !flat.includes(picked) ? 0 : -1} onClick={() => (onPick(PROMPT), setBrowsing(false))}>
                  <b>Prompt for a model</b>
                </button>
              </li>
            </ul>
          ) : null}
          {groups.map((g) => (
            <section key={g.id} aria-labelledby={`cat-g-${g.id}`}>
              <h2 id={`cat-g-${g.id}`}>
                {g.label} <span>{g.types.length}</span>
              </h2>
              <ul>
                {g.types.map((t) => (
                  <li key={t}>
                    <button type="button" data-type={t} aria-current={t === picked ? "true" : undefined} tabIndex={t === picked || (!flat.includes(picked) && t === flat[0]) ? 0 : -1} onClick={() => (onPick(t), setBrowsing(false))}>
                      <b>{t}</b>
                      {needs(t) ? (
                        <>
                          <i aria-hidden="true" />
                          <small aria-hidden="true">{needs(t)}</small>
                        </>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {flat.length === 0 ? <p className="catalog-none">No component matches “{query}”.</p> : null}
        </div>
      </nav>
      {picked === PROMPT ? <PromptPage theme={theme} brand={brand} onBrand={onBrand} /> : <ComponentPage key={picked} type={picked} theme={theme} brand={brand} onBrand={onBrand} />}
    </div>
  );
}

function ComponentPage({ type, theme, brand, onBrand }: { type: string; theme: Theme; brand: BrandId; onBrand: (b: BrandId) => void }) {
  const branded = brandOf(brand);
  const def = definitionOf(type);
  const fixture = FIXTURES[type];
  const rows = propRows(def);
  const [diags, setDiags] = useState<Diagnostic[]>([]);
  const [called, setCalled] = useState<string | undefined>();
  const [nonce, setNonce] = useState(0);
  const onDiagnostic = useCallback((d: Diagnostic) => setDiags((prev) => (prev.some((x) => x.code === d.code && x.message === d.message) ? prev : [...prev, d])), []);
  const actions = useMemo<Record<string, HostAction>>(() => ({ "catalog.demo": { handler: (payload) => setCalled(JSON.stringify(payload ?? {})) } }), []);
  const spec = useMemo(() => (fixture ? fixtureSpec(type, fixture) : ""), [type, fixture]);
  const [draft, setDraft] = useState(spec);
  const [invalid, setInvalid] = useState<string | undefined>();
  const [built, setBuilt] = useState(() => (fixture ? fixtureMessage(type, fixture) : undefined));
  // An edit is judged by the engine like anything a model sends; broken JSON keeps the last render.
  const edit = (text: string) => {
    setDraft(text);
    let parsed: { data?: never; surface?: { id?: unknown } } | null;
    try {
      parsed = JSON.parse(text) as typeof parsed;
    } catch (error) {
      setInvalid(error instanceof Error ? error.message : "Invalid JSON");
      return;
    }
    const surface = parsed?.surface;
    setInvalid(undefined);
    setDiags([]);
    setCalled(undefined);
    setBuilt({ data: parsed?.data ?? {}, message: { id: `catalog-${type.toLowerCase()}`, status: "complete", parts: [{ type: "surface", id: String(surface?.id ?? "example"), surface: surface as never }] } });
    setNonce((n) => n + 1);
  };
  const reset = () => {
    edit(spec);
  };
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);
  const errors = causes(diags.filter((d) => d.severity === "error"));

  const contract: [string, string | undefined][] = [
    ["Children", childrenLabel(def)],
    ["May be bound", def.bindable === "*" ? "Any prop" : list(def.bindable)],
    ["Must be bound", list([...(def.requiresBinding ?? []), ...(def.requiresBindings ?? []).map((name) => `every value in ${name}`)])],
    ["URL props", list(def.urlProps)],
    ["Bound URLs", def.allowBoundUrl ? "Allowed with a host origin allowlist" : undefined],
    ["Action props", list(def.actionProps)],
    ["Accessible name", def.a11y?.nameProp ? `From ${def.a11y.nameProp}` : undefined],
    ["Text alternative", def.a11y?.requiresTextAlternative ? "Required" : undefined],
  ];

  return (
    <article className="catalog-page" aria-labelledby="cat-title">
      <header className="catalog-head">
        <h2 id="cat-title">{type}</h2>
        <span className="role-tag">{ROLES.find((r) => r.id === (def.role ?? "layout"))?.label}</span>
        {fixture ? <p>{fixture.use}</p> : null}
      </header>

      <section className="catalog-block" aria-labelledby="cat-example">
        <div className="block-head">
          <h3 id="cat-example">Example</h3>
          <span className={invalid ? "validity" : errors.length ? "validity bad" : "validity ok"}>{invalid ? (errors.length ? "Last version, refused" : "Last version") : errors.length ? `${errors.length} error${errors.length === 1 ? "" : "s"}` : diags.length ? `Valid · ${diags.length} note${diags.length === 1 ? "" : "s"}` : "Valid"}</span>
          <span className="spacer" />
          <BrandPicker id="catalog-brand" value={brand} onChange={onBrand} />
          <button type="button" className="meta-btn" onClick={reset} title="Render the example again from its spec">
            Reset
          </button>
        </div>
        <div className="catalog-stage" data-state={invalid ? "waiting" : errors.length ? "refused" : undefined}>
          {built ? (
            <ParergonProvider registry={everything} key={nonce} theme={theme} actions={actions} onDiagnostic={onDiagnostic} {...(branded ? { brand: branded } : {})}>
              <ParergonMessage message={built.message as never} data={built.data} mode="planned" onDiagnostic={onDiagnostic} />
            </ParergonProvider>
          ) : (
            <p className="quiet">No example is written for this component yet.</p>
          )}
        </div>
        {Object.hasOwn(extraCatalog, type) ? <p className="catalog-note">An extra, outside the default catalog: add extraCatalog from @parergon/react/extras to use it.</p> : null}
        {Object.hasOwn(businessCatalog, type) ? <p className="catalog-note">A business card, from @parergon/react/packs. In the {PACKS.filter(([, p]) => p.own.includes(type)).map(([id]) => id).join(" and ")} pack.</p> : null}
        {Object.hasOwn(agentCatalog, type) ? <p className="catalog-note">A card for agents, from @parergon/react/agents. In the {Object.entries(agentPacks).find(([, p]) => p.own.includes(type))![0]} pack.</p> : null}
        {type === "Design" ? <p className="catalog-note">For a model able to design: add designCatalog from @parergon/react/packs beside a pack.</p> : null}
        {fixture?.note ? <p className="catalog-note">{fixture.note}</p> : null}
        {called ? (
          <p className="catalog-note" role="status">
            Host action <code>catalog.demo</code> called with <code>{called}</code>
          </p>
        ) : null}
        {diags.length > 0 ? (
          <ul className="catalog-diags">
            {diags.map((d) => (
              <li key={`${d.code}:${d.message}`} data-severity={d.severity}>
                <code>{d.code}</code> {d.message}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="catalog-block" aria-labelledby="cat-props">
        <div className="block-head">
          <h3 id="cat-props">Props</h3>
        </div>
        {rows ? (
          rows.length === 0 ? (
            <p className="quiet pad">Takes no props.</p>
          ) : (
            <table className="props-table">
              <thead>
                <tr>
                  <th scope="col">Prop</th>
                  <th scope="col">Type</th>
                  <th scope="col">Required</th>
                  <th scope="col">Binding</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.name}>
                    <th scope="row">
                      <code>{r.name}</code>
                    </th>
                    <td>
                      <code className="type">{r.type}</code>
                    </td>
                    <td>{r.required ? "Yes" : <span className="quiet">No</span>}</td>
                    <td>{r.binding === "must" ? <span className="bind must">{r.required ? "Must bind" : "Must bind if sent"}</span> : r.binding === "may" ? <span className="bind">May bind</span> : <span className="quiet">Literal</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : (
          <p className="quiet pad">This schema comes from another validation library, so its props cannot be listed here.</p>
        )}
      </section>

      <section className="catalog-block" aria-labelledby="cat-contract">
        <div className="block-head">
          <h3 id="cat-contract">Contract</h3>
          <span className="quiet">Enforced by the engine before anything renders</span>
        </div>
        <dl className="contract">
          {contract.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v ?? <span className="quiet">None</span>}</dd>
            </div>
          ))}
        </dl>
      </section>

      {spec ? (
        <section className="catalog-block catalog-source" aria-labelledby="cat-spec">
          <div className="block-head">
            <h3 id="cat-spec">Spec</h3>
            <span className={invalid ? "bad" : "quiet"} role="status">
              {invalid ? "Not valid JSON, so the example waits." : "What a model sends. Edit it."}
            </span>
            <span className="spacer" />
            <button type="button" className="meta-btn" onClick={() => navigator.clipboard.writeText(draft).then(() => setCopied(true), () => undefined)}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="catalog-spec">
            <JsonEditor value={draft} onChange={edit} label={`${type} example spec`} />
          </div>
        </section>
      ) : null}
    </article>
  );
}
