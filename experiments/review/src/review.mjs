/**
 * Proposed changes, from the moment an assistant makes them to the receipt. Nothing of a chat app or a transport is in here.
 *
 * - An assistant can propose and can ask how it went. It cannot sign: that takes a key which only the page is given.
 * - What is signed is a list, and exactly that list is carried out, once.
 * - What a person turned down or undid is not proposed again, until the issue says something new or the person asks for it.
 * - A write that got no answer is not tried again. It is looked up, and is "unknown" when that does not settle it.
 */
import * as box from "#box";
import { act, after, closed, has, isClosed, same, words } from "./sets.mjs";

export const MOST = 50;
const HOUR = 60 * 60 * 1000;
/** Another process may be at it. After this long without a sign of life it is not. One issue takes up to six calls of 20 seconds each. */
const SILENT = 5 * 60_000;
class Refused extends Error {}
const refuse = (why) => { throw new Refused(why); };
/** Why the rules held something back, in words. */
export const held = (k) => (k.why === "closing" ? "closing is off" : k.why === "with protected" ? "it has a protected label, so people close it" : `"${k.label}" is ${k.why === "new" ? "a new label" : "protected"}`);
export const isRefused = (e) => e instanceof Refused;

/** `ours` are lists that were made here and may say that an issue is closed. An assistant's may not. */
const labels = (v, what, ours) => {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.some((l) => typeof l !== "string" || !l.trim() || l.length > 50 || /[\u0000-\u001f]/.test(ours && isClosed(l) ? "" : l))) refuse(`${what} has to be a list of label names`);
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
  box.list(folder);
  const file = (id) => box.join(folder, `${id}.json`);
  /** The runs that this process carries out. */
  const mine = new Map();
  const keep = (p) => { p.touched = now(); box.write(file(p.id), JSON.stringify(p)); };
  const load = (id) => {
    if (typeof id !== "string" || !/^[a-z0-9]{8}$/.test(id) || !box.has(file(id))) refuse("There is no such proposal");
    const p = mine.get(id) ?? JSON.parse(box.read(file(id)));
    // The first version kept one key, and not when it was signed.
    p.keys ??= [p.key];
    if (p.state !== "open") p.signed ??= p.made;
    if (p.state === "running" && !mine.has(id) && now() - p.touched > SILENT) {
      for (const r of p.rows) if (r.end === "writing") Object.assign(r, { end: "unknown", note: "The app was closed while this was written. Look at the issue." }); else if (r.end === "waiting") Object.assign(r, { end: "skipped", note: "The app was closed before its turn" });
      p.state = "done";
      keep(p);
    }
    return p;
  };
  const withKey = ({ id, key }) => {
    const p = load(id);
    if (typeof key !== "string" || !p.keys.some((k) => box.equal(box.digest(key), k))) refuse("Only the page that shows this proposal can do that");
    return p;
  };
  /** What the page may see. */
  const view = ({ id, repo, state, rows, known, fresh, undoes, rules, kept, fine, draft }) => ({ id, repo, state, known, fresh, undoes, rules, kept, fine: fine?.length ?? 0, rows, draft });
  const all = () => box.list(folder).filter((f) => /^[a-z0-9]{8}\.json$/.test(f)).flatMap((f) => { try { return [load(f.slice(0, 8))]; } catch (e) { console.error(`${f} cannot be read and is passed over: ${e.message}`); return []; } }).sort((a, b) => a.made - b.made);
  const of = (repo) => all().filter((p) => p.repo.toLowerCase() === repo.toLowerCase());
  /** The shorter of the time there was when it was proposed and what the rules say now. What is too old does not come to life again. */
  const hoursOf = (p, rules = p.rules) => Math.min(p.rules?.hours ?? 24, rules?.hours ?? 24);
  const waits = (p) => p.state === "open" && now() - p.made <= hoursOf(p) * HOUR;
  const at = (issue, how, label) => `${issue} ${how} ${label.toLowerCase()}`;
  const closes = (r) => r.after.some(isClosed) && !r.before.some(isClosed);
  const moves = (before, to) => [...to.filter((l) => !has(before, l)).map((l) => ["add", l]), ...before.filter((l) => !has(to, l)).map((l) => ["remove", l])];
  /** What was undone already and is still undone: "issue how label" of the first proposal. To undo an undo brings it back. */
  function undone(id, list = all()) {
    const out = new Set();
    for (const u of list.filter((x) => x.undoes === id && x.state !== "open")) {
      const back = undone(u.id, list);
      for (const r of u.rows.filter((x) => x.end === "done")) for (const [how, l] of moves(r.before, r.after)) if (!back.has(at(r.issue, how, l))) out.add(at(r.issue, how === "add" ? "remove" : "add", l));
    }
    return out;
  }
  /** What the person said no to, by issue, kind and label, with what the issue said then. A later yes takes it back. */
  function noes(repo) {
    const no = new Map();
    for (const p of of(repo).filter((x) => x.state !== "open").sort((a, b) => a.signed - b.signed)) {
      for (const r of p.rows.filter((x) => x.end === "done")) for (const [how, l] of moves(r.before, r.after)) {
        no.delete(at(r.issue, how, l));
        if (p.undoes) no.set(at(r.issue, how === "add" ? "remove" : "add", l), { about: r.about, when: p.signed, undone: true });
      }
      if (!p.undoes) for (const d of p.declined ?? []) no.set(at(d.issue, d.how, d.label), { about: d.about, when: p.signed });
    }
    return (issue, how, label, about) => { const n = no.get(at(issue, how, label)); return n?.about === about ? n : undefined; };
  }

  const rulesOf = async (repo) => { try { return await on.rules(repo); } catch (e) { return refuse(e.message.replace(/\.$/, "")); } };

  const named = (repo) => {
    if (typeof repo !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(repo)) refuse('"repo" has to be like "owner/name"');
    if (only && !only.some((r) => r.toLowerCase() === repo.toLowerCase())) refuse(`${repo} is not among the repositories that may be changed here (${only.join(", ") || "none"}). The person can add it in the settings of this extension`);
  };

  /** Whether an issue may be closed. One with a protected label is for people to close. */
  const barred = (rules, before) => (!rules.closing ? "closing" : before.some((l) => has(rules.protect, l)) ? "with protected" : "");

  async function propose({ repo, changes, fine = [], again = false } = {}, undoes) {
    named(repo);
    if (!Array.isArray(changes) || !changes.length) refuse('"changes" has to be a list with at least one change');
    if (!Array.isArray(fine) || fine.length > 100 || fine.some((n) => !Number.isInteger(n) || n < 1)) refuse('"fine" has to be a list of at most 100 issue numbers');
    if (changes.length > MOST) refuse(`At most ${MOST} changes go in one proposal, and these are ${changes.length}. Propose the most important first`);
    const asked = changes.map((c) => {
      if (!Number.isInteger(c?.issue) || c.issue < 1) refuse('Each change needs "issue", the number of an issue');
      const [add, remove] = [labels(c.add, `"add" of issue ${c.issue}`, undoes), labels(c.remove, `"remove" of issue ${c.issue}`, undoes)];
      if (add.some((l) => has(remove, l))) refuse(`Issue ${c.issue} has the same label under "add" and "remove"`);
      if (c.close !== undefined && !["completed", "not_planned"].includes(c.close)) refuse(`"close" of issue ${c.issue} has to be "completed" or "not_planned"`);
      if (c.close) add.push(closed(c.close));
      return { issue: c.issue, add, remove, why: typeof c.why === "string" ? c.why.slice(0, 200) : "" };
    });
    const twice = asked.find((c, i) => asked.findIndex((x) => x.issue === c.issue) !== i);
    if (twice) refuse(`Issue ${twice.issue} is in the list twice. Put its labels in one change`);
    const rules = await rulesOf(repo);
    if (asked.length > rules.changes) refuse(`The rules of ${repo} allow ${rules.changes} changes in one proposal, and these are ${asked.length}. Propose the most important first`);
    // The labels as they are now come from the server, and not from what the assistant remembers.
    const unread = [];
    const read = await some(asked, 5, async (c) => { try { return { ...c, ...(await on.read(repo, c.issue)) }; } catch (e) { unread.push(`${c.issue} (${e.message})`); } });
    // What is closed already is not closed again for another reason.
    for (const r of read) if (r && !undoes && r.labels.some(isClosed)) r.add = r.add.filter((l) => !isClosed(l));
    for (const r of read) if (r) r.work = r.mind;
    await some(undoes ? [] : read.filter((r) => r?.add.some(isClosed)), 5, async (r) => {
      try {
        const last = await on.last(repo, r);
        if (last?.reporter) r.mind = [`The reporter wrote last, on ${last.on}`, ...r.mind];
      } catch (e) { unread.push(`${r.issue} (${e.message})`); }
    });
    if (unread.length) refuse(`These issues could not be read, so nothing was proposed: ${unread.join(", ")}`);
    const looked = await some([...new Set(fine)].filter((n) => !asked.some((c) => c.issue === n)), 5, async (issue) => { try { return { issue, about: (await on.read(repo, issue)).about }; } catch { return null; } });
    const there = await on.all(repo);
    const no = undoes || again ? () => undefined : noes(repo);
    if (!rules.newLabels && !there) refuse(`The rules of ${repo} allow no new labels, and which ones it has could not be read`);
    // What the rules forbid is taken out and told, and the rest is still proposed.
    const kept = [];
    const free = (issue, about, before, list, adding) => list.filter((l) => {
      if (has(before, l) === adding) return true;
      const why = isClosed(l) ? (adding ? barred(rules, before) : "") : has(rules.protect, l) ? "protected" : adding && !rules.newLabels && !has(there, l) ? "new" : "";
      if (why) { kept.push({ issue, label: l, why }); return false; }
      const said = no(issue, adding ? "add" : "remove", l, about);
      if (said) kept.push({ issue, label: l, why: said.undone ? "undone" : "turned down", how: adding ? "add" : "remove", when: said.when });
      return !said;
    });
    // A label put in place of another is one change. If none of the new ones may come, the old one stays, or the issue would be left bare.
    // One for one it holds the other way round as well, or an issue would have two priorities.
    // What goes with a closing was meant for a closed issue. If it may not be closed, all of it stays as it is.
    const rows = read.map(({ issue, title, about, labels: before, add, remove, why, mind, work, changed, shut }) => {
      const [come, go] = [free(issue, about, before, add, true), free(issue, about, before, remove, false)];
      const [wanted, comes] = [add, come].map((list) => list.filter((l) => !has(before, l)));
      const stuck = remove.filter((l) => has(before, l) && !has(go, l));
      const half = !undoes && wanted.length === 1 && remove.length === 1 && stuck.length === 1;
      const stays = half || (wanted.some(isClosed) && !comes.some(isClosed));
      return { issue, title, about, before, after: stays ? before : after(before, come, wanted.length && !comes.length ? [] : go), why, facts: { mind, work, changed, shut } };
    }).map(({ facts: { mind, work, changed, shut }, ...r }) => ({ ...r, ...(closes(r) ? { work, changed, ...(mind.length ? { mind } : {}) } : {}), ...(shut && r.before.some(isClosed) ? { shut } : {}) })).filter((r) => !same(r.before, r.after));
    const ruled = kept.filter((k) => !k.when);
    if (!rows.length && kept.length > ruled.length) refuse(`The person turned this down or undid it before, and the issues say nothing new since, so it is not proposed again: ${kept.filter((k) => k.when).map((k) => `${act(k.how, k.label)} at #${k.issue}`).join(", ")}. Only if the person asks for it now, set "again" to true`);
    if (!rows.length && kept.length) refuse(`The rules of ${repo} allow none of it: ${kept.map((k) => `${held(k)} (issue ${k.issue})`).join(", ")}`);
    if (!rows.length) refuse(undoes ? "There is nothing left to undo. The labels it added are gone, and those it took away are back" : "All of those issues are like that already. There is nothing to change");
    const id = box.number();
    const key = box.secret();
    const names = rows.flatMap((r) => [...r.before, ...r.after]);
    const known = [...(there ?? []), ...names].filter((l, i, all) => all.findIndex((x) => x.toLowerCase() === l.toLowerCase()) === i).sort((a, b) => a.localeCompare(b));
    const fresh = there ? known.filter((l) => !has(there, l) && !isClosed(l)) : [];
    const p = { id, keys: [box.digest(key)], repo, state: "open", made: now(), rows, known, fresh, undoes, rules, kept, fine: looked.filter(Boolean), looked: [...read, ...looked.filter(Boolean)].map(({ issue, about }) => ({ issue, about })) };
    keep(p);
    return { ...view(p), key, without: read.filter((r) => !rows.some((x) => x.issue === r.issue) && !kept.some((k) => k.issue === r.issue)).length };
  }

  /**
   * The way back is a proposal like any other: it is shown, edited and signed. Only the labels that were changed are turned round,
   * on the issue as it is today, so what people did to it since stays.
   */
  async function undo({ id } = {}) {
    const p = load(id);
    if (p.state === "running") refuse("It is still under way. Wait until it is done, or stop it");
    const done = p.rows.filter((r) => r.end === "done");
    if (!done.length) refuse("Nothing of that proposal was changed, so there is nothing to undo");
    // What was turned round once is done with. If somebody set the label again since, it is theirs.
    const was = undone(id);
    const changes = done.map((r) => { const left = moves(r.before, r.after).filter(([how, l]) => !was.has(at(r.issue, how, l))); const of = (k) => left.filter(([how]) => how === k).map(([, l]) => l); return { issue: r.issue, add: of("remove"), remove: of("add") }; }).filter((c) => c.add.length + c.remove.length);
    if (!changes.length) refuse("All of it was undone already, so there is nothing left to undo. What people changed since stays");
    // An issue that was opened and closed again since looks as we left it, and is not. That closing is somebody else's.
    const theirs = [];
    await some(changes.filter((c) => c.remove.some(isClosed)), 5, async (c) => {
      const ours = done.find((r) => r.issue === c.issue).shut;
      try { const { shut } = await on.read(p.repo, c.issue); if (ours && shut && shut !== ours) theirs.push(c.issue); } catch { /* It is read again below, and told there. */ }
    });
    const left = changes.filter((c) => !theirs.includes(c.issue));
    if (!left.length) refuse(`There is nothing left to undo. ${theirs.map((n) => `#${n}`).join(", ")} ${theirs.length === 1 ? "was" : "were"} opened and closed again since, and that is not ours`);
    return propose({ repo: p.repo, changes: left }, id).then((r) => ({ ...r, theirs, unsure: p.rows.filter((x) => x.end === "unknown").map((x) => x.issue) }));
  }
  /** The open issues that were in no signed list yet, or that say something new since. */
  async function news({ repo } = {}) {
    named(repo);
    let got;
    try { got = await on.open(repo); } catch (e) { refuse(`The issues could not be listed: ${e.message}`); }
    // By what they said then: an issue that was rewritten while its list waits is new again. So is one that was signed and not carried out.
    const [seen, waiting] = [new Map(), new Map()];
    for (const p of of(repo)) for (const l of p.looked ?? []) {
      const end = p.rows.find((r) => r.issue === l.issue)?.end;
      if (p.state === "open" ? waits(p) : ["waiting", "writing"].includes(end)) waiting.set(l.issue, l.about);
      else if (["failed", "skipped", "unknown"].includes(end)) seen.delete(l.issue);
      else if (p.state !== "open") seen.set(l.issue, l.about);
    }
    const waitsNow = (i) => waiting.get(i.issue) === i.about;
    const fresh = got.issues.filter((i) => !waitsNow(i) && seen.get(i.issue) !== i.about);
    return { whole: got.whole, open: got.issues.length, waiting: got.issues.filter(waitsNow).length, issues: fresh.slice(0, MOST).map(({ about, ...i }) => ({ ...i, body: i.body.slice(0, 1500), is: seen.has(i.issue) || waiting.has(i.issue) ? "changed since" : "new" })), more: Math.max(0, fresh.length - MOST) };
  }
  /** Open issues where nothing happened for long, the longest first, with what speaks against closing each. GitHub counts a new label as something. */
  async function quiet({ repo, days = 90 } = {}) {
    named(repo);
    if (!Number.isInteger(days) || days < 14) refuse('"days" has to be a whole number of at least 14');
    let got;
    try { got = await on.open(repo); } catch (e) { refuse(`The issues could not be listed: ${e.message}`); }
    const rules = await rulesOf(repo);
    const old = got.issues.filter((i) => Date.parse(i.changed) < now() - days * 24 * HOUR).sort((a, b) => Date.parse(a.changed) - Date.parse(b.changed));
    const no = noes(repo);
    const free = old.filter((i) => !barred(rules, i.labels) && !["completed", "not_planned"].some((r) => no(i.issue, "add", closed(r), i.about)));
    const some30 = await some(free.slice(0, 30), 5, async (i) => {
      try { const at = await on.read(repo, i.issue); const last = await on.last(repo, { ...at, issue: i.issue }).catch((e) => { at.mind.unshift(e.message); return null; }); return { issue: i.issue, title: i.title, body: i.body.slice(0, 600), labels: i.labels, quiet_since: String(i.changed).slice(0, 10), comments: at.comments, ...(last ? { last_comment: { on: last.on, by: last.reporter ? "the reporter" : last.bot ? "a bot" : "somebody else", text: last.text } } : {}), ...(at.mind.length ? { mind: at.mind } : {}) }; } catch { return null; }
    });
    return { issues: some30.filter(Boolean), old: old.length, kept: old.length - free.length, more: Math.max(0, free.length - 30), whole: got.whole, closing: rules.closing };
  }
  /** Shows a list again, such as in another chat. The page there gets a key of its own. */
  function reopen({ id } = {}) {
    const p = load(id);
    if (p.state === "running" || (p.state === "open" && box.has(`${file(id)}.signed`))) refuse("It is being carried out right now. Ask again in a moment");
    if (p.state === "open" && !waits(p)) refuse("This proposal is too old to be signed. Make a new one");
    const key = box.secret();
    p.keys = [...p.keys.slice(-9), box.digest(key)];
    keep(p);
    return { ...view(p), key };
  }
  const undoSigned = (input = {}) => undo({ id: withKey(input).id });

  const takeOnce = (id) => { try { box.once(`${file(id)}.signed`); } catch { refuse("This proposal was signed already"); } };
  const stillOpen = (p) => { if (p.state === "declined") refuse("This proposal was turned down already"); if (p.state !== "open") refuse("This proposal was signed already"); };
  /** What the person has edited so far, so that it is there when the list is opened again. It decides nothing. */
  function draft({ id, key, rows } = {}) {
    const p = withKey({ id, key });
    stillOpen(p);
    if (box.has(`${file(id)}.signed`)) refuse("This proposal was signed already");
    if (!Array.isArray(rows)) refuse("There is no list to keep");
    p.draft = rows.filter((r) => p.rows.some((x) => x.issue === r?.issue)).map((r) => ({ issue: r.issue, on: r.on !== false, after: labels(r.after, `"after" of issue ${r.issue}`, true).filter((l) => has(p.known, l)) }));
    keep(p);
    return { id, state: p.state };
  }
  /** A no to all of it. Nothing is written, and none of it is proposed again until the issues say something new. */
  function decline(input = {}) {
    const p = withKey(input);
    stillOpen(p);
    takeOnce(p.id);
    p.signed = now();
    p.declined = p.rows.flatMap((r) => moves(r.before, r.after).map(([how, label]) => ({ issue: r.issue, how, label, about: r.about })));
    p.left = p.rows.map((r) => r.issue);
    p.state = "declined";
    delete p.draft;
    keep(p);
    return view(p);
  }

  async function sign({ id, key, rows: signed } = {}) {
    const p = withKey({ id, key });
    stillOpen(p);
    // They are read again: the ones of today count, and not those of when it was proposed.
    const rules = await rulesOf(p.repo);
    const hours = hoursOf(p, rules);
    if (now() - p.made > hours * HOUR) refuse(`This proposal is more than ${hours} hour${hours === 1 ? "" : "s"} old. Ask for a new one`);
    if (signed?.length > rules.changes) refuse(`The rules of ${p.repo} allow ${rules.changes} changes at once`);
    if (!Array.isArray(signed) || !signed.length) refuse("Nothing was chosen");
    // A label can be gone since it was proposed, and GitHub would make it again without a word.
    const there = rules.newLabels ? null : await on.all(p.repo);
    if (!rules.newLabels && !there) refuse(`The rules of ${p.repo} allow no new labels, and which ones it has could not be read`);
    const seen = new Set();
    const final = signed.map((s) => {
      const row = p.rows.find((r) => r.issue === s?.issue);
      if (!row || seen.has(s.issue)) refuse("The signed list holds an issue that was not proposed, or one twice");
      seen.add(s.issue);
      const to = labels(s.after, `"after" of issue ${s.issue}`, true);
      if (to.some((l) => isClosed(l) && !has([...row.before, ...row.after], l)) || to.filter(isClosed).length > 1) refuse(`Nobody proposed to close issue ${s.issue} like that`);
      if (to.some(isClosed) && !row.before.some(isClosed) && barred(rules, [...row.before, ...to])) refuse(`The rules of ${p.repo} keep issue ${s.issue} from being closed here`);
      if (to.some((l) => !has(p.known, l))) refuse(`Issue ${s.issue} has a label that is neither in the repository nor in the proposal`);
      const moved = [...to.filter((l) => !has(row.before, l)), ...row.before.filter((l) => !has(to, l))];
      const held = moved.find((l) => has(rules.protect, l));
      if (held) refuse(`"${held}" is protected by the rules of ${p.repo}, and issue ${s.issue} would change it`);
      const made = !rules.newLabels && to.find((l) => !isClosed(l) && !has(row.before, l) && !has(there, l));
      if (made) refuse(`The rules of ${p.repo} allow no new labels, and "${made}" is not there${has(p.fresh, made) ? "" : " any more"}`);
      if (same(to, row.before)) refuse(`Issue ${s.issue} would stay as it is`);
      return { ...row, edited: !same(to, row.after), after: to, end: "waiting" };
    });
    // Made only if it is not there: of two that sign at once, also from two processes, one gets through.
    takeOnce(id);
    delete p.draft;
    p.rules = rules;
    p.signed = now();
    p.declined = p.rows.flatMap((r) => { const to = final.find((f) => f.issue === r.issue)?.after ?? r.before; return moves(r.before, r.after).filter(([how, l]) => has(to, l) !== (how === "add")).map(([how, label]) => ({ issue: r.issue, how, label, about: r.about })); });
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
      if (!same(at.labels, row.before)) { end(row, "skipped", at.labels.some(isClosed) !== row.before.some(isClosed) ? `Somebody ${at.labels.some(isClosed) ? "closed" : "reopened"} it since` : `Its labels were changed since: ${at.labels.map(words).join(", ") || "none now"}`); continue; }
      // Words that were written since can make the change wrong. The way back does not hang on them.
      if (!p.undoes && row.about && at.about !== row.about) { end(row, "skipped", "Somebody rewrote it or commented since. It is worth another look."); continue; }
      if (!p.undoes && closes(row)) {
        // Closing says that nothing is left to do. What was not known when it was signed can make that wrong.
        const news = at.mind.filter((m) => !(row.work ?? at.mind).includes(m));
        if (news.length) { end(row, "skipped", `${news.join(". ")}. That is new since the list was made.`); continue; }
        if (row.changed && at.changed !== row.changed) { end(row, "skipped", "Something happened on it since, such as an edited comment. It is worth another look."); continue; }
      }
      if (p.undoes && row.before.some(isClosed) && !row.after.some(isClosed) && row.shut && at.shut && at.shut !== row.shut) { end(row, "skipped", "It was opened and closed again since, and that is not ours to undo."); continue; }
      if (p.stopped) { end(row, "skipped", "You stopped before its turn"); continue; }
      let answer;
      try { answer = await on.write(p.repo, row.issue, row.after, row.before); } catch (e) { answer = { lost: e.message }; }
      // What the server says of a write is not the proof. What it holds afterwards is.
      let holds;
      try { const is = await on.read(p.repo, row.issue); holds = is.labels; if (is.shut) row.shut = is.shut; } catch { /* It stays unknown. */ }
      if (answer.refused && holds && same(holds, row.after)) end(row, "skipped", "Somebody else made the same change. Ours was refused, so it is not ours to undo.");
      else if (holds && same(holds, row.after)) end(row, "done", answer.lost ? "No answer came, but the issue is as you signed it." : undefined);
      else if (answer.refused && holds && same(holds, row.before)) end(row, "failed", answer.refused);
      else if (!holds) end(row, "unknown", "It could not be read after the write, so how it ended is not known. Look at the issue.");
      else if (closes(row) && has(holds, closed())) end(row, "unknown", "It is closed, but GitHub does not say why. Look at the issue.");
      else end(row, "unknown", answer.lost ? "No answer came, and it may still go through. It was not tried again. Look at the issue." : "It is not as it was signed. Look at the issue.");
    }
    p.state = "done";
    keep(p);
  }

  const stop = (input = {}) => { const p = withKey(input); if (mine.has(p.id)) p.stopped = true; return view(p); };
  const look = (input = {}) => view(withKey(input));
  /** For the assistant, in words. It needs no key and changes nothing. */
  const tell = ({ id } = {}) => {
    if (id === undefined) {
      return all().reverse().slice(0, 10).map((p) => `${p.id}, ${new Date(p.made).toISOString().slice(0, 16).replace("T", " ")} UTC, ${p.repo}${p.undoes ? `, undoes ${p.undoes}` : ""}: ${p.state === "open" ? `${p.rows.length} proposed, ${waits(p) ? "waits for the person" : "not signed and too old now"}` : p.state === "declined" ? `${p.rows.length} proposed, all turned down` : `${p.rows.filter((r) => r.end === "done").length} of ${p.rows.length} changed`}`).join("\n") || "There are no proposals yet.";
    }
    const p = load(id);
    if (p.state === "open") return `Nothing of proposal ${id} is changed. The person has not signed it.`;
    if (p.state === "declined") return `The person turned down all of proposal ${id}. Nothing is changed. Do not propose it again unless they ask.`;
    const of = (how) => p.rows.filter((r) => r.end === how);
    const list = (rows, note) => rows.map((r) => `#${r.issue} ${note ? r.note : r.after.map(words).join(", ") || "no labels"}`).join("; ");
    const parts = [`${of("done").length} changed: ${list(of("done")) || "none"}`];
    if (of("failed").length) parts.push(`${of("failed").length} failed: ${list(of("failed"), true)}`);
    if (of("skipped").length) parts.push(`${of("skipped").length} skipped: ${list(of("skipped"), true)}`);
    if (of("unknown").length) parts.push(`${of("unknown").length} not known: ${list(of("unknown"), true)}`);
    if (p.left.length) parts.push(`The person left out ${p.left.map((n) => `#${n}`).join(", ")}`);
    const edited = p.rows.filter((r) => r.edited);
    if (edited.length) parts.push(`The person changed your proposal for ${edited.map((r) => `#${r.issue}`).join(", ")}`);
    return `${p.state === "running" ? "Still at work. " : ""}${parts.join(".\n")}.`;
  };
  return { propose, news, quiet, reopen, undo, undoSigned, draft, decline, sign, stop, look, tell };
}
