/** The one kind of change there is: labels on the issues of a repository, through the tools of GitHub's own server. */
import { createHash } from "node:crypto";
import { readRules } from "./rules.mjs";

export const READS = ["list_issues", "search_issues", "issue_read", "list_label", "get_label"];
const plain = (l) => String(typeof l === "object" && l ? l.name : l);
const said = (r) => (r.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
/** What an issue says, in short. It differs when somebody rewrote it or commented, and not when its labels change. */
const about = (i) => createHash("sha256").update(JSON.stringify([i.title ?? "", i.body ?? "", i.comments ?? 0])).digest("base64url").slice(0, 16);
/** All pages of a list, or null when the server does not say whether there are more. */
async function pages(call, name, args, field, most) {
  const all = [];
  let after;
  for (let n = 0; n < most; n++) {
    const r = await call(name, { ...args, perPage: 100, ...(after ? { after } : {}) });
    if (r.isError) throw new Error(said(r).slice(0, 300) || "The server refused");
    const at = JSON.parse(said(r));
    const list = Array.isArray(at) ? at : at?.[field];
    if (!Array.isArray(list)) throw new Error("The server gave something else than a list");
    all.push(...list);
    const info = at.pageInfo;
    if (!info?.hasNextPage) return { all, whole: info ? true : Number.isInteger(at.totalCount) ? at.totalCount <= all.length : list.length < 100 };
    if (!info.endCursor || info.endCursor === after) break;
    after = info.endCursor;
  }
  return { all, whole: false };
}
/** `call(name, args)` asks the server. It throws when no answer came. */
export const labelsOf = (call) => ({
  rules: (repo) => readRules(call, repo),
  /** The labels there are, or null where the server does not tell. GitHub makes a label that is not there without a word, so it matters. */
  async all(repo) {
    const [owner, name] = repo.split("/");
    try {
      const { all, whole } = await pages(call, "list_label", { owner, repo: name }, "labels", 20);
      return whole ? all.map(plain) : null;
    } catch { return null; }
  },
  /** The open issues, the newest first. */
  async open(repo) {
    const [owner, name] = repo.split("/");
    const { all, whole } = await pages(call, "list_issues", { owner, repo: name, state: "OPEN", orderBy: "CREATED_AT", direction: "DESC" }, "issues", 10);
    return { whole, issues: all.map((i) => ({ issue: i.number, title: String(i.title ?? ""), body: String(i.body ?? ""), labels: (i.labels ?? []).map(plain), about: about(i) })) };
  },
  async read(repo, issue) {
    const [owner, name] = repo.split("/");
    const r = await call("issue_read", { method: "get", owner, repo: name, issue_number: issue });
    if (r.isError) throw new Error(said(r).slice(0, 300) || "The server refused");
    const at = JSON.parse(said(r));
    // GitHub leaves "labels" out where there are none, so that is no fault.
    if (at.number !== issue || typeof at.title !== "string" || !Array.isArray(at.labels ?? [])) throw new Error("The server gave something else than that issue");
    return { title: at.title, labels: (at.labels ?? []).map(plain), about: about(at) };
  },
  /** The tool puts the whole set in place of the one there was. */
  async write(repo, issue, labels) {
    const [owner, name] = repo.split("/");
    const r = await call("issue_write", { method: "update", owner, repo: name, issue_number: issue, labels });
    return r.isError ? { refused: said(r).slice(0, 300) || "The server refused" } : {};
  },
});
