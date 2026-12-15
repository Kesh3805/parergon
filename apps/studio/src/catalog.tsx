/**
 * The Catalog space (PRD §12): every registered component, its contract as the engine enforces
 * it, its props as its schema declares them, and a live example rendered through the engine.
 */
import type { Diagnostic } from "@parergon/core";
import { defaultCatalog, describeSchema, ParergonMessage, ParergonProvider, type HostAction, type SchemaInfo, type Theme } from "@parergon/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BrandPicker, brandOf, type BrandId } from "./brand.js";
import { JsonEditor } from "./editor.js";
import { FIXTURES, fixtureMessage, fixtureSpec } from "./catalog-fixtures.js";

const ROLES = [
  { id: "text", label: "Text" },
  { id: "layout", label: "Layout" },
  { id: "data", label: "Data" },
  { id: "interactive", label: "Input" },
  { id: "media", label: "Media" },
  { id: "planning", label: "Planning" },
] as const;

type Definition = (typeof defaultCatalog)[string]["definition"];

const TYPES = Object.keys(defaultCatalog);
const definitionOf = (type: string): Definition => defaultCatalog[type]!.definition;

/** A schema as a short TypeScript-like type. */
export function typeLabel(info: SchemaInfo, depth = 0): string {
  switch (info.kind) {
    case "nullable-number":
      return "number | null";
    case "literal":
      return info.values.map((v) => (typeof v === "string" ? `"${v}"` : String(v))).join(" | ");
    case "array": {
      const item = typeLabel(info.item, depth + 1);
      return info.item.kind === "literal" || info.item.kind === "nullable-number" ? `(${item})[]` : `${item}[]`;
    }
    case "object": {
      if (depth > 0) return `{ ${Object.entries(info.shape).map(([k, v]) => `${k}${v.optional ? "?" : ""}`).join(", ")} }`;
      return "object";
    }
    default:
      return info.kind;
  }
}

interface PropRow {
  readonly name: string;
  readonly type: string;
  readonly required: boolean;
  readonly binding: "must" | "may" | undefined;
}

export function propRows(def: Definition): PropRow[] | undefined {
  const info = describeSchema(def.props);
  if (!info || info.kind !== "object") return undefined;
  const bindable = def.bindable === "*" ? undefined : new Set(def.bindable ?? []);
  const must = new Set(def.requiresBinding ?? []);
  return Object.entries(info.shape).map(([name, v]) => ({
    name,
    type: typeLabel(v, 1),
    required: !v.optional,
    binding: must.has(name) ? "must" : def.bindable === "*" || bindable?.has(name) ? "may" : undefined,
  }));
}

const list = (xs: readonly string[] | undefined) => (xs && xs.length > 0 ? xs.join(", ") : undefined);

function childrenLabel(def: Definition): string {
  const c = def.children ?? "none";
  if (c === "none") return "None (a leaf)";
  if (c === "any") return "Any component";
  return c.join(", ");
}

export function Catalog({ theme, initial, onPick, brand, onBrand }: { theme: Theme; initial: string | undefined; onPick: (type: string) => void; brand: BrandId; onBrand: (b: BrandId) => void }) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState(() => (initial && defaultCatalog[initial] ? initial : "Kpi"));
  const pick = useCallback(
    (t: string) => {
      setPicked(t);
      onPick(t);
    },
    [onPick],
  );
  const q = query.trim().toLowerCase();
  const groups = useMemo(
    () =>
      ROLES.map((r) => ({
        ...r,
        types: TYPES.filter((t) => (definitionOf(t).role ?? "layout") === r.id).filter((t) => !q || t.toLowerCase().includes(q) || (FIXTURES[t]?.use ?? "").toLowerCase().includes(q)),
      })).filter((g) => g.types.length > 0),
    [q],
  );
  const flat = groups.flatMap((g) => g.types);
  const listRef = useRef<HTMLDivElement>(null);
  // A component opened by link or from Search may be far down the list.
  useEffect(() => {
    listRef.current?.querySelector(`[data-type="${picked}"]`)?.scrollIntoView({ block: "nearest" });
  }, [picked]);
  const onListKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const i = flat.indexOf(picked);
    const next = flat[Math.max(0, Math.min(flat.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
    if (!next) return;
    pick(next);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-type="${next}"]`)?.focus();
  };

  return (
    <div className="catalog">
      <nav className="catalog-nav" aria-label="Components">
        <div className="catalog-search">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM14 14l-3.5-3.5" /></svg>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Filter ${TYPES.length} components`} aria-label="Filter components" />
        </div>
        <div className="catalog-list" ref={listRef} onKeyDown={onListKey}>
          {groups.map((g) => (
            <section key={g.id} aria-labelledby={`cat-g-${g.id}`}>
              <h2 id={`cat-g-${g.id}`}>
                {g.label} <span>{g.types.length}</span>
              </h2>
              <ul>
                {g.types.map((t) => (
                  <li key={t}>
                    <button type="button" data-type={t} aria-current={t === picked ? "true" : undefined} tabIndex={t === picked || (!flat.includes(picked) && t === flat[0]) ? 0 : -1} onClick={() => pick(t)}>
                      <b>{t}</b>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {groups.length === 0 ? <p className="catalog-none">No component matches “{query}”.</p> : null}
        </div>
      </nav>
      <ComponentPage key={picked} type={picked} theme={theme} brand={brand} onBrand={onBrand} />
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
    try {
      const { data, surface } = JSON.parse(text) as { data?: never; surface?: { id?: unknown } };
      setInvalid(undefined);
      setDiags([]);
      setCalled(undefined);
      setBuilt({ data: data ?? {}, message: { id: `catalog-${type.toLowerCase()}`, status: "complete", parts: [{ type: "surface", id: String(surface?.id), surface: surface as never }] } });
      setNonce((n) => n + 1);
    } catch (error) {
      setInvalid(error instanceof Error ? error.message : "Invalid JSON");
    }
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
  const errors = diags.filter((d) => d.severity === "error");

  const contract: [string, string | undefined][] = [
    ["Children", childrenLabel(def)],
    ["May be bound", def.bindable === "*" ? "Any prop" : list(def.bindable)],
    ["Must be bound", list(def.requiresBinding)],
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
          <span className={errors.length ? "validity bad" : "validity ok"}>{errors.length ? `${errors.length} error${errors.length === 1 ? "" : "s"}` : diags.length ? `Valid · ${diags.length} note${diags.length === 1 ? "" : "s"}` : "Valid"}</span>
          <span className="spacer" />
          <BrandPicker id="catalog-brand" value={brand} onChange={onBrand} />
          <button type="button" className="meta-btn" onClick={reset} title="Render the example again from its spec">
            Reset
          </button>
        </div>
        <div className="catalog-stage">
          {built ? (
            <ParergonProvider key={nonce} theme={theme} actions={actions} onDiagnostic={onDiagnostic} {...(branded ? { brand: branded } : {})}>
              <ParergonMessage message={built.message as never} data={built.data} mode="planned" onDiagnostic={onDiagnostic} />
            </ParergonProvider>
          ) : (
            <p className="quiet">No example is written for this component yet.</p>
          )}
        </div>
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
        <section className="catalog-block" aria-labelledby="cat-spec">
          <div className="block-head">
            <h3 id="cat-spec">Spec</h3>
            <span className={invalid ? "bad" : "quiet"} role="status">
              {invalid ? "Not valid JSON yet. The example keeps its last version." : "What a model sends. Edit it and the example follows."}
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
