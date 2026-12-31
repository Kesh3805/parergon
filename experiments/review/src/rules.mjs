/**
 * The rules of a repository, from `.parergon.yml` on its default branch. They hold for everybody who proposes through this.
 * What cannot be read or understood stops everything: a rule that is misspelt must not be a rule that is quietly gone.
 */
import { parseDocument } from "yaml";

export const FILE = ".parergon.yml";
export const NONE = { file: false, changes: 50, protect: [], newLabels: true, closing: true, hours: 24 };
const bad = (why) => { throw new Error(`${FILE} of this repository cannot be used, so nothing can be changed: ${why}`); };
const only = (at, name, allowed) => {
  if (at === undefined) return {};
  // Nothing after the colon is more likely a slip than a wish.
  if (!at || typeof at !== "object" || Array.isArray(at)) bad(`"${name}" has to hold ${allowed.map((k) => `"${k}"`).join(", ")}`);
  for (const k of Object.keys(at)) if (!allowed.includes(k)) bad(`it has "${name ? `${name}.` : ""}${k}", which this version does not know`);
  return at;
};
const whole = (v, name, most) => { if (!Number.isInteger(v) || v < 1 || v > most) bad(`"${name}" has to be a whole number from 1 to ${most}`); return v; };

export function rulesFrom(text) {
  const doc = parseDocument(text, { uniqueKeys: true, schema: "core" });
  if (doc.errors.length) bad(doc.errors[0].message.split("\n")[0]);
  let top;
  try { top = doc.toJS({ maxAliasCount: 0 }); } catch (e) { bad(e.message); }
  const all = only(top, "", ["version", "limits", "protect", "new_labels", "closing", "review"]);
  if (all.version !== 1) bad('it needs "version: 1"');
  const limits = only(all.limits, "limits", ["changes"]);
  const protect = only(all.protect, "protect", ["labels"]);
  const review = only(all.review, "review", ["expires_in"]);
  const labels = protect.labels === undefined ? [] : protect.labels;
  if (!Array.isArray(labels) || labels.some((l) => typeof l !== "string" || !l.trim())) bad('"protect.labels" has to be a list of names');
  if (all.new_labels !== undefined && typeof all.new_labels !== "boolean") bad('"new_labels" has to be true or false');
  if (all.closing !== undefined && typeof all.closing !== "boolean") bad('"closing" has to be true or false');
  let hours = NONE.hours;
  if (review.expires_in !== undefined) {
    const m = /^(\d+)h$/.exec(String(review.expires_in));
    if (!m) bad('"review.expires_in" has to be hours, like "8h"');
    hours = whole(Number(m[1]), "review.expires_in", 24);
  }
  return { file: true, changes: limits.changes === undefined ? NONE.changes : whole(limits.changes, "limits.changes", 50), protect: labels.map((l) => l.trim()), newLabels: all.new_labels ?? true, closing: all.closing ?? true, hours };
}

/** The file through GitHub's `get_file_contents`. No `ref` is given, so it is the one on the default branch. */
export async function readRules(call, repo) {
  const [owner, name] = repo.split("/");
  const r = await call("get_file_contents", { owner, repo: name, path: FILE });
  const content = r.content ?? [];
  const said = content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
  if (r.isError) {
    // Only this one answer means that there is no file. Any other, such as "no access", is not taken for it.
    if (/file does not exist in the repository/i.test(said)) return NONE;
    throw new Error(`Whether this repository has rules could not be found out, so nothing can be changed: ${said.slice(0, 200)}`);
  }
  const file = content.find((c) => c.type === "resource")?.resource;
  // Without a file the server may name others that end alike. Those are not the rules of the repository.
  if (!file) { if (/potential match/i.test(said)) return NONE; throw new Error(`${FILE} came in a form that cannot be read, so nothing can be changed`); }
  return rulesFrom(file.text ?? Buffer.from(file.blob ?? "", "base64").toString("utf8"));
}
