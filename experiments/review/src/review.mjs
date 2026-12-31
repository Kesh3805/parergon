/**
 * Proposed changes, from the moment an assistant makes them to the receipt. Nothing of a chat app or a transport is in here.
 *
 * - An assistant can propose and can ask how it went. It cannot sign: that takes a key which only the page is given.
 * - What is signed is a list, and exactly that list is carried out, once.
 * - A write that got no answer is not tried again. It is looked up, and is "unknown" when that does not settle it.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, has, same } from "./sets.mjs";

export const MOST = 50;
const HOUR = 60 * 60 * 1000;
/** Another process may be at it. After this long without a sign of life it is not. */
const SILENT = 90_000;
const hash = (s) => createHash("sha256").update(s).digest();
class Refused extends Error {}
const refuse = (why) => { throw new Refused(why); };
export const isRefused = (e) => e instanceof Refused;

const labels = (v, what) => {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.some((l) => typeof l !== "string" || !l.trim() || l.length > 50 || /[\u0000-\u001f,]/.test(l))) refuse(`${what} has to be a list of label names`);
  return v.map((l) => l.trim()).filter((l, i, all) => all.findIndex((x) => x.toLowerCase() === l.toLowerCase()) === i);
};
/** `each` for all of a list, a few at a time, in order of the list. */
async function some(list, n, each) {
  const out = Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (next < list.length) { const i = next++; out[i] = await each(list[i]); } }));
  return out;
}

/** `only` are the repositories that the person let it change. Without it there is no such limit. */
export function createReview({ on, folder, only, now = Date.now }) {
  mkdirSync(folder, { recursive: true });
  const file = (id) => join(folder, `${id}.json`);
  /** The runs that this process carries out. */
  const mine = new Map();
  const keep = (p) => { p.touched = now(); writeFileSync(`${file(p.id)}.new`, JSON.stringify(p)); renameSync(`${file(p.id)}.new`, file(p.id)); };
  const load = (id) => {
    if (typeof id !== "string" || !/^[a-z0-9]{8}$/.test(id) || !existsSync(file(id))) refuse("There is no such proposal");
    const p = mine.get(id) ?? JSON.parse(readFileSync(file(id), "utf8"));
    if (p.state === "running" && !mine.has(id) && now() - p.touched > SILENT) {
      for (const r of p.rows) if (r.end === "writing") Object.assign(r, { end: "unknown", note: "The app was closed while this was written. Look at the issue." }); else if (r.end === "waiting") Object.assign(r, { end: "skipped", note: "The app was closed before its turn" });
      p.state = "done";
      keep(p);
    }
    return p;
  };
  const withKey = ({ id, key }) => {
    const p = load(id);
    if (typeof key !== "string" || !timingSafeEqual(hash(key), Buffer.from(p.key, "hex"))) refuse("Only the page that shows this proposal can do that");
    return p;
  };
  /** What the page may see. */
  const view = ({ id, repo, state, rows, known, fresh, undoes, rules, kept }) => ({ id, repo, state, known, fresh, undoes, rules, kept, rows });

  const rulesOf = async (repo) => { try { return await on.rules(repo); } catch (e) { return refuse(e.message.replace(/\.$/, "")); } };

  async function propose({ repo, changes } = {}, undoes) {
    if (typeof repo !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(repo)) refuse('"repo" has to be like "owner/name"');
    if (only && !only.some((r) => r.toLowerCase() === repo.toLowerCase())) refuse(`${repo} is not among the repositories that may be changed here (${only.join(", ") || "none"}). The person can add it in the settings of this extension`);
    if (!Array.isArray(changes) || !changes.length) refuse('"changes" has to be a list with at least one change');
    if (changes.length > MOST) refuse(`At most ${MOST} changes go in one proposal, and these are ${changes.length}. Propose the most important first`);
    const asked = changes.map((c) => {
      if (!Number.isInteger(c?.issue) || c.issue < 1) refuse('Each change needs "issue", the number of an issue');
      const [add, remove] = [labels(c.add, `"add" of issue ${c.issue}`), labels(c.remove, `"remove" of issue ${c.issue}`)];
      if (add.some((l) => has(remove, l))) refuse(`Issue ${c.issue} has the same label under "add" and "remove"`);
      return { issue: c.issue, add, remove, why: typeof c.why === "string" ? c.why.slice(0, 200) : "" };
    });
    const twice = asked.find((c, i) => asked.findIndex((x) => x.issue === c.issue) !== i);
    if (twice) refuse(`Issue ${twice.issue} is in the list twice. Put its labels in one change`);
    const rules = await rulesOf(repo);
    if (asked.length > rules.changes) refuse(`The rules of ${repo} allow ${rules.changes} changes in one proposal, and these are ${asked.length}. Propose the most important first`);
    // The labels as they are now come from the server, and not from what the assistant remembers.
    const unread = [];
    const read = await some(asked, 5, async (c) => { try { return { ...c, ...(await on.read(repo, c.issue)) }; } catch (e) { unread.push(`${c.issue} (${e.message})`); } });
    if (unread.length) refuse(`These issues could not be read, so nothing was proposed: ${unread.join(", ")}`);
    const there = await on.all(repo);
    if (!rules.newLabels && !there) refuse(`The rules of ${repo} allow no new labels, and which ones it has could not be read`);
    // What the rules forbid is taken out and told, and the rest is still proposed.
    const kept = [];
    const free = (issue, before, list, adding) => list.filter((l) => {
      if (has(before, l) === adding) return true;
      const why = has(rules.protect, l) ? "protected" : adding && !rules.newLabels && !has(there, l) ? "new" : "";
      if (why) kept.push({ issue, label: l, why });
      return !why;
    });
    const rows = read.map(({ issue, title, labels: before, add, remove, why }) => ({ issue, title, before, after: after(before, free(issue, before, add, true), free(issue, before, remove, false)), why })).filter((r) => !same(r.before, r.after));
    if (!rows.length && kept.length) refuse(`The rules of ${repo} allow none of it: ${kept.map((k) => `"${k.label}" is ${k.why === "new" ? "a new label" : "protected"} (issue ${k.issue})`).join(", ")}`);
    if (!rows.length) refuse(undoes ? "There is nothing left to undo. The labels it added are gone, and those it took away are back" : "All of those issues have these labels already. There is nothing to change");
    const id = randomBytes(8).toString("hex").slice(0, 8);
    const key = randomBytes(24).toString("base64url");
    const named = rows.flatMap((r) => [...r.before, ...r.after]);
    const known = [...(there ?? []), ...named].filter((l, i, all) => all.findIndex((x) => x.toLowerCase() === l.toLowerCase()) === i).sort((a, b) => a.localeCompare(b));
    const fresh = there ? known.filter((l) => !has(there, l)) : [];
    const p = { id, key: hash(key).toString("hex"), repo, state: "open", made: now(), rows, known, fresh, undoes, rules, kept };
    keep(p);
    return { ...view(p), key, without: asked.length - rows.length };
  }

  /**
   * The way back is a proposal like any other: it is shown, edited and signed. Only the labels that were changed are turned round,
   * on the issue as it is today, so what people did to it since stays.
   */
  function undo({ id } = {}) {
    const p = load(id);
    if (p.state === "running") refuse("It is still under way. Wait until it is done, or stop it");
    const done = p.rows.filter((r) => r.end === "done");
    if (!done.length) refuse("Nothing of that proposal was changed, so there is nothing to undo");
    return propose({ repo: p.repo, changes: done.map((r) => ({ issue: r.issue, add: r.before.filter((l) => !has(r.after, l)), remove: r.after.filter((l) => !has(r.before, l)) })) }, id);
  }
  const undoSigned = (input = {}) => undo({ id: withKey(input).id });

  async function sign({ id, key, rows: signed } = {}) {
    const p = withKey({ id, key });
    if (p.state !== "open") refuse("This proposal was signed already");
    // They are read again: the ones of today count, and not those of when it was proposed.
    const rules = await rulesOf(p.repo);
    if (now() - p.made > rules.hours * HOUR) refuse(`This proposal is more than ${rules.hours} hours old. Ask for a new one`);
    if (signed?.length > rules.changes) refuse(`The rules of ${p.repo} allow ${rules.changes} changes at once`);
    if (!Array.isArray(signed) || !signed.length) refuse("Nothing was chosen");
    const seen = new Set();
    const final = signed.map((s) => {
      const row = p.rows.find((r) => r.issue === s?.issue);
      if (!row || seen.has(s.issue)) refuse("The signed list holds an issue that was not proposed, or one twice");
      seen.add(s.issue);
      const to = labels(s.after, `"after" of issue ${s.issue}`);
      if (to.some((l) => !has(p.known, l))) refuse(`Issue ${s.issue} has a label that is neither in the repository nor in the proposal`);
      const moved = [...to.filter((l) => !has(row.before, l)), ...row.before.filter((l) => !has(to, l))];
      const held = moved.find((l) => has(rules.protect, l));
      if (held) refuse(`"${held}" is protected by the rules of ${p.repo}, and issue ${s.issue} would change it`);
      const made = !rules.newLabels && to.find((l) => has(p.fresh, l));
      if (made) refuse(`The rules of ${p.repo} allow no new labels, and "${made}" is one`);
      if (same(to, row.before)) refuse(`Issue ${s.issue} would stay as it is`);
      return { ...row, edited: !same(to, row.after), after: to, end: "waiting" };
    });
    // Made only if it is not there: of two that sign at once, also from two processes, one gets through.
    try { closeSync(openSync(`${file(id)}.signed`, "wx")); } catch { refuse("This proposal was signed already"); }
    p.rules = rules;
    p.left = p.rows.filter((r) => !seen.has(r.issue)).map((r) => r.issue);
    p.rows = final;
    p.state = "running";
    keep(p);
    mine.set(id, p);
    const ended = run(p).finally(() => mine.delete(id));
    return { ...view(p), ended };
  }

  async function run(p) {
    const end = (row, how, note) => { Object.assign(row, { end: how, ...(note ? { note } : {}) }); keep(p); };
    for (const row of p.rows) {
      if (p.stopped) { end(row, "skipped", "You stopped before its turn"); continue; }
      end(row, "writing");
      let at;
      try { at = await on.read(p.repo, row.issue); } catch (e) { end(row, "failed", `It could not be read, so nothing was written. ${e.message}`); continue; }
      if (!same(at.labels, row.before)) { end(row, "skipped", `Its labels were changed since: ${at.labels.join(", ") || "none now"}`); continue; }
      let answer;
      try { answer = await on.write(p.repo, row.issue, row.after); } catch (e) { answer = { lost: e.message }; }
      // What the server says of a write is not the proof. What it holds afterwards is.
      let holds;
      try { holds = (await on.read(p.repo, row.issue)).labels; } catch { /* It stays unknown. */ }
      if (holds && same(holds, row.after)) end(row, "done");
      else if (answer.refused && holds && same(holds, row.before)) end(row, "failed", answer.refused);
      else end(row, "unknown", answer.lost ? "No answer came, and it may still go through. It was not tried again. Look at the issue." : "The labels afterwards are not the signed ones. Look at the issue.");
    }
    p.state = "done";
    keep(p);
  }

  const stop = (input = {}) => { const p = withKey(input); if (mine.has(p.id)) p.stopped = true; return view(p); };
  const look = (input = {}) => view(withKey(input));
  /** For the assistant, in words. It needs no key and changes nothing. */
  const tell = ({ id } = {}) => {
    if (id === undefined) {
      const all = readdirSync(folder).filter((f) => /^[a-z0-9]{8}\.json$/.test(f)).map((f) => load(f.slice(0, 8))).sort((a, b) => b.made - a.made).slice(0, 10);
      return all.map((p) => `${p.id}, ${new Date(p.made).toISOString().slice(0, 16).replace("T", " ")} UTC, ${p.repo}${p.undoes ? `, undoes ${p.undoes}` : ""}: ${p.state === "open" ? `${p.rows.length} proposed, not signed` : `${p.rows.filter((r) => r.end === "done").length} of ${p.rows.length} changed`}`).join("\n") || "There are no proposals yet.";
    }
    const p = load(id);
    if (p.state === "open") return `Nothing of proposal ${id} is changed. The person has not signed it.`;
    const of = (how) => p.rows.filter((r) => r.end === how);
    const list = (rows, note) => rows.map((r) => `#${r.issue} ${note ? r.note : r.after.join(", ") || "no labels"}`).join("; ");
    const parts = [`${of("done").length} changed: ${list(of("done")) || "none"}`];
    if (of("failed").length) parts.push(`${of("failed").length} failed: ${list(of("failed"), true)}`);
    if (of("skipped").length) parts.push(`${of("skipped").length} skipped: ${list(of("skipped"), true)}`);
    if (of("unknown").length) parts.push(`${of("unknown").length} not known: ${list(of("unknown"), true)}`);
    if (p.left.length) parts.push(`The person left out ${p.left.map((n) => `#${n}`).join(", ")}`);
    const edited = p.rows.filter((r) => r.edited);
    if (edited.length) parts.push(`The person changed your proposal for ${edited.map((r) => `#${r.issue}`).join(", ")}`);
    return `${p.state === "running" ? "Still at work. " : ""}${parts.join(".\n")}.`;
  };
  return { propose, undo, undoSigned, sign, stop, look, tell };
}
