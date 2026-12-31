import { App, applyDocumentTheme, applyHostFonts, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps/app-with-deps";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { has, same } from "../src/sets.mjs";
import "./view.css";

const FOR_VIEW = "org.ostriumlabs.parergon/review";
const root = createRoot(document.getElementById("root"));
const app = new App({ name: "Parergon Review", version: "0.0.0" }, {});
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const ask = async (name, args) => {
  const r = await app.callServerTool({ name, arguments: args });
  const text = r.content?.find((c) => c.type === "text")?.text ?? "";
  if (r.isError) throw new Error(text || "That did not work");
  return JSON.parse(text);
};
const ENDS = { waiting: "Waiting", writing: "Changing", done: "Changed", failed: "Failed", skipped: "Left alone", unknown: "Not known" };
/** What needs a look comes first. */
const ORDER = ["failed", "unknown", "skipped", "writing", "waiting", "done"];

function Check({ on, mixed, label, ...rest }) {
  const box = useRef(null);
  useEffect(() => { box.current.indeterminate = !!mixed; }, [mixed]);
  return <label className="check"><input ref={box} type="checkbox" checked={on} aria-label={label} {...rest} /><span aria-hidden="true" /></label>;
}

const Lock = () => <svg className="lock" viewBox="0 0 12 14" width="10" height="12" aria-hidden="true"><path d="M3 6V4a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /><rect x="1" y="6" width="10" height="7.4" rx="2.4" fill="currentColor" /></svg>;
/** The rules of the repository in one line, and what they took out of this proposal. */
function Rules({ rules, kept: all, rows }) {
  const kept = all?.filter((k) => !k.when);
  if (!rules?.file) return null;
  const parts = [`at most ${many(rules.changes, "change")} at once`, rules.protect.length ? `${rules.protect.join(", ")} protected` : "", rules.newLabels ? "" : "no new labels", `sign within ${many(rules.hours, "hour")}`].filter(Boolean);
  return (
    <details className="rules">
      <summary><Lock />Repository rules{kept?.length ? <b>{many(kept.length, "label")} held back</b> : null}</summary>
      <p>From .parergon.yml: {parts.join(", ")}.</p>
      {kept?.length ? <ul>{kept.map((k) => <li key={k.issue + k.label}>#{k.issue}: {k.label} {k.why === "new" ? "would be a new label" : "is protected"}{rows.some((r) => r.issue === k.issue) ? "" : ", so this issue stays as it is"}</li>)}</ul> : null}
    </details>
  );
}

const day = (t) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
/** What was proposed again although the person had said no. It is left out, and said. */
function Before({ kept }) {
  const no = kept?.filter((k) => k.when) ?? [];
  if (!no.length) return null;
  return (
    <details className="rules">
      <summary>{no.length} left out<b>you said no before</b></summary>
      <p>They come back if the issue changes, or if you ask for them.</p>
      <ul>{no.map((k) => <li key={k.issue + k.how + k.label}>#{k.issue}: {k.how === "add" ? "add" : "take away"} {k.label}, {k.why} on {day(k.when)}</li>)}</ul>
    </details>
  );
}

/** What was done, to paste into an issue, a pull request or a chat. */
const receipt = ({ repo, rows, id }) => {
  const plain = (s) => s.replace(/[\\`*_[\]<>|#@]/g, "\\$&").replace(/\s+/g, " ");
  const ticks = (s) => `\`${s.replaceAll("`", "'")}\``;
  const line = (r) => {
    const did = [...r.after.filter((l) => !has(r.before, l)).map((l) => `+ ${ticks(l)}`), ...r.before.filter((l) => !has(r.after, l)).map((l) => `− ${ticks(l)}`)].join(", ");
    return `| ${repo}#${r.issue} ${plain(r.title)} | ${did} | ${ENDS[r.end]} |`;
  };
  const count = ORDER.filter((k) => rows.some((r) => r.end === k)).map((k) => `${rows.filter((r) => r.end === k).length} ${ENDS[k].toLowerCase()}`).reverse().join(", ");
  return `**${repo}: ${count}**\n\n| Issue | Labels | Result |\n| --- | --- | --- |\n${rows.map(line).join("\n")}\n\nProposed by an assistant, edited and signed by a person with [Parergon Review](https://parergon.ostriumlabs.org). Receipt ${id}\n`;
};
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* A frame may be kept from it. The old way often still works. */ }
  const box = Object.assign(document.createElement("textarea"), { value: text });
  box.className = "unseen";
  document.body.append(box); box.select();
  try { return document.execCommand("copy"); } catch { return false; } finally { box.remove(); }
}

/** The labels of an issue as they would be: kept, new, and taken away. A new one is dropped and a taken one is given back by pressing it. */
function Labels({ row, to, known, change, fixed, held }) {
  const gone = row.before.filter((l) => !has(to, l));
  return (
    <div className="labels">
      {to.map((l) => {
        const old = has(row.before, l);
        if (!fixed && old && has(held, l)) return <span key={l} className="label" data-held><Lock />{l}<span className="unseen">, protected</span></span>;
        if (fixed) return <span key={l} className="label" data-new={!old || undefined}>{old ? null : <b aria-hidden="true">+</b>}{old ? "" : <span className="unseen">added </span>}{l}</span>;
        return <button key={l} type="button" className="label" data-new={!old || undefined} aria-label={`${old ? "Take away" : "Do not add"} ${l}, issue ${row.issue}`} onClick={() => change(to.filter((x) => x !== l))}>{old ? null : <b aria-hidden="true">+</b>}{l}<i aria-hidden="true">×</i></button>;
      })}
      {gone.map((l) => fixed
        ? <span key={l} className="label" data-gone><span className="unseen">taken away </span><s>{l}</s></span>
        : <button key={l} type="button" className="label" data-gone aria-label={`Keep ${l}, issue ${row.issue}`} onClick={() => change([...to, l])}><s>{l}</s><i aria-hidden="true">↺</i></button>)}
      {fixed ? null : (
        <span className="label add">
          <span aria-hidden="true">Add</span>
          <select aria-label={`Add a label to issue ${row.issue}`} value="" onChange={(e) => change([...to, e.target.value])}>
            <option value="" disabled>Add a label</option>
            {known.filter((l) => !has(to, l) && (!has(held, l) || has(row.before, l))).map((l) => <option key={l}>{l}</option>)}
          </select>
        </span>
      )}
    </div>
  );
}

function Review({ first, next }) {
  const [now, setNow] = useState(first);
  const [picks, setPicks] = useState(() => new Map(first.rows.map((r) => [r.issue, { on: true, to: r.after }])));
  const [only, setOnly] = useState("all");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const told = useRef(false);
  const list = useRef(null);
  const free = useRef(false);
  const [copied, setCopied] = useState("");
  const { id, key } = first;
  const open = now.state === "open";

  /** The page may be opened again long after: it asks how things stand, and goes on asking while something is under way. */
  useEffect(() => {
    let [live, timer, missed] = [true, 0, 0];
    const look = async () => {
      let state;
      try {
        const { told: words, ...r } = await ask("look_at_changes", { id, key });
        if (!live) return;
        [missed, state] = [0, r.state];
        setNow((was) => ({ ...was, ...r }));
        setWrong("");
        if (r.state === "done" && !told.current) {
          told.current = true;
          void app.updateModelContext({ content: [{ type: "text", text: `Proposal ${id} was signed and carried out. ${words}` }] }).catch(() => {});
        }
      } catch (e) {
        if (!live) return;
        state = "running";
        if (++missed > 2) setWrong(`How it stands could not be read: ${e.message}`);
      }
      if (live && state === "running" && missed < 20) timer = setTimeout(look, 700);
    };
    void look();
    return () => { live = false; clearTimeout(timer); };
  }, [id, key, now.state === "running"]);

  const rows = now.rows;
  const chosen = open ? rows.filter((r) => { const p = picks.get(r.issue); return p.on && !same(p.to, r.before); }) : rows;
  const edited = open ? rows.filter((r) => picks.get(r.issue).on && !same(picks.get(r.issue).to, r.after)).length : 0;
  const groups = useMemo(() => {
    const count = new Map();
    const add = (k) => count.set(k, (count.get(k) ?? 0) + 1);
    // Grouped by what was proposed, so that a row does not run away while it is edited.
    for (const r of rows) if (open) { for (const l of r.after) if (!has(r.before, l)) add(l); } else add(r.end);
    return open ? [...count].sort((a, b) => b[1] - a[1]) : [...count].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
  }, [rows, open]);
  const inGroup = (r) => only === "all" || (open ? has(r.after, only) && !has(r.before, only) : r.end === only);
  const seen = now.state === "done" ? rows.filter(inGroup).sort((a, b) => ORDER.indexOf(a.end) - ORDER.indexOf(b.end)) : rows.filter(inGroup);
  const seenOn = seen.filter((r) => picks.get(r.issue)?.on).length;
  const set = (list, to) => setPicks((was) => { const next = new Map(was); for (const r of list) next.set(r.issue, { ...next.get(r.issue), ...to }); return next; });
  const over = rows.filter((r) => !["waiting", "writing"].includes(r.end)).length;
  const of = (how) => rows.filter((r) => r.end === how).length;

  const writing = now.state === "running" ? rows.find((r) => r.end === "writing")?.issue : undefined;
  /** The list goes along with the work, until the person scrolls it. A new state is read from its top. */
  useEffect(() => { free.current = false; list.current.scrollTop = 0; }, [now.state, only]);
  useEffect(() => {
    const row = writing && !free.current && list.current.querySelector(`[data-issue="${writing}"]`);
    if (row) list.current.scrollTop = row.offsetTop - 120;
  }, [writing]);

  const sign = async () => {
    setBusy(true); setWrong("");
    try {
      const r = await ask("sign_changes", { id, key, rows: chosen.map((r) => ({ issue: r.issue, after: picks.get(r.issue).to })) });
      setOnly("all");
      setNow((was) => ({ ...was, ...r }));
    } catch (e) { setWrong(e.message); } finally { setBusy(false); }
  };
  const back = async () => { setBusy(true); setWrong(""); try { next(await ask("undo_changes", { id, key })); } catch (e) { setWrong(e.message); setBusy(false); } };
  const stop = () => { setBusy(true); void ask("stop_changes", { id, key }).catch((e) => setWrong(e.message)).finally(() => setBusy(false)); };

  const title = open ? (now.undoes ? `Undo ${many(rows.length, "change")}` : many(rows.length, "proposed change")) : now.state === "running" ? `Changing ${over + 1 > rows.length ? rows.length : over + 1} of ${rows.length}` : of("done") === rows.length ? `All ${rows.length} changed` : `${of("done")} of ${rows.length} changed`;
  const rest = ["failed", "skipped", "unknown"].filter(of).map((k) => `${of(k)} ${ENDS[k].toLowerCase()}`).join(", ");
  return (
    <section className="card" aria-label="Proposed changes">
      <header>
        <h1>{title}</h1>
        <p>{now.repo}{open ? (now.undoes ? ". What others changed since stays. Nothing is undone until you sign." : `.${now.fine ? ` ${now.fine} more need nothing.` : ""} Nothing is changed until you sign.`) : rest ? `. ${rest}.` : ""}</p>
      </header>
      {open ? <><Rules rules={now.rules} kept={now.kept} rows={now.rows} /><Before kept={now.kept} /></> : null}
      {open && now.fresh?.length ? <p className="fresh">{now.fresh.join(", ")} {now.fresh.length === 1 ? "is a new label" : "are new labels"} in this repository. Signing makes {now.fresh.length === 1 ? "it" : "them"}.</p> : null}
      {groups.length > 1 ? (
        <div className="groups" role="group" aria-label="Show">
          {[["all", rows.length], ...groups].map(([k, n]) => <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly(k)}>{k === "all" ? "All" : open ? k : ENDS[k]} <span>{n}</span></button>)}
        </div>
      ) : null}
      {open ? (
        <div className="every">
          <Check on={seenOn === seen.length} mixed={seenOn > 0 && seenOn < seen.length} label={`Choose all ${seen.length} shown`} onChange={(e) => set(seen, { on: e.target.checked })} />
          <span>{seenOn} of {seen.length} chosen{only === "all" ? "" : ` with ${only}`}</span>
        </div>
      ) : now.state === "running" ? <div className="bar" role="progressbar" aria-label="Changes carried out" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={over}><span style={{ transform: `scaleX(${over / rows.length})` }} /></div> : null}
      <ul ref={list} tabIndex={0} aria-label="Issues" onWheel={() => { free.current = true; }} onPointerDown={() => { free.current = true; }} onKeyDown={() => { free.current = true; }}>
        {seen.map((r) => {
          const p = picks.get(r.issue);
          const off = open && !p.on;
          return (
            <li key={r.issue} data-issue={r.issue} data-off={off || undefined}>
              {open ? <Check on={p.on} label={`Issue ${r.issue}: ${r.title}`} onChange={(e) => set([r], { on: e.target.checked })} /> : <span className="end" data-end={r.end} aria-hidden="true" />}
              <div>
                <h2><span>#{r.issue}</span> {r.title}</h2>
                {open && r.why ? <p>{r.why}</p> : null}
                <Labels row={r} to={open ? p.to : r.after} known={now.known} held={now.rules?.protect ?? []} fixed={!open || off} change={(to) => set([r], { to })} />
                {r.note ? <p className="note"><b>{ENDS[r.end]}.</b> {r.note}</p> : null}
                {open ? null : <span className="unseen">{ENDS[r.end]}</span>}
              </div>
            </li>
          );
        })}
      </ul>
      {wrong ? <p className="wrong" role="alert">{wrong}</p> : null}
      {now.state === "done" ? (
        <footer>
          <button type="button" className="stop" onClick={async () => setCopied((await copy(receipt(now))) ? "Copied, ready to paste" : "This chat app does not let a page copy")}>Copy receipt</button>
          {of("done") ? <button type="button" className="stop" disabled={busy} onClick={back}>Undo</button> : null}
          <span aria-live="polite">{copied}</span>
        </footer>
      ) : (
        <footer>
          {open ? (
            <>
              <button type="button" className="sign" disabled={busy || !chosen.length} onClick={sign}>{busy ? "Signing" : chosen.length ? `Sign ${many(chosen.length, "change")}` : "Nothing chosen"}</button>
              <span aria-live="polite">{[rows.length - chosen.length ? `${rows.length - chosen.length} left out` : "", edited ? `${edited} edited by you` : ""].filter(Boolean).join(", ")}</span>
            </>
          ) : <button type="button" className="stop" disabled={busy} onClick={stop}>Stop</button>}
        </footer>
      )}
    </section>
  );
}

/** One proposal, and after it the one that undoes it. */
function Page({ first }) {
  const [at, setAt] = useState(first);
  return <Review key={at.id} first={at} next={setAt} />;
}

const host = (ctx) => {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
};
app.ontoolresult = (result) => {
  const first = result._meta?.[FOR_VIEW];
  // Without its key the page could show a list and not sign it. That is said, and not hidden.
  if (first) root.render(<Page key={first.id} first={first} />);
  else if (result.isError) root.render(null);
  else root.render(<p className="wrong">This chat app did not hand the list over to the page, so it cannot be signed here. Nothing was changed.</p>);
};
app.onhostcontextchanged = host;
app.onteardown = async () => ({});
await app.connect();
host(app.getHostContext());
