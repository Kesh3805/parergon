/** The changes there are: labels on the issues of a repository, and closing them, through the tools of GitHub's own server. */
import { digest } from "#box";
import { readRules } from "./rules.mjs";
import { closed, isClosed, reasonOf, same } from "./sets.mjs";

export const READS = ["list_issues", "search_issues", "issue_read", "list_label", "get_label"];
const plain = (l) => String(typeof l === "object" && l ? l.name : l);
const said = (r) => (r.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
/** What an issue says, in short. It differs when somebody rewrote it or commented, and not when its labels change. */
const about = (i) => digest(JSON.stringify([i.title ?? "", i.body ?? "", i.comments ?? 0]), "base64url").slice(0, 16);
/** What somebody should know before it is closed. */
const mind = (i) => [
  i.assignees?.length ? `Assigned to ${i.assignees.map((a) => a?.login ?? a).slice(0, 3).join(", ")}` : "",
  i.milestone ? `In milestone ${i.milestone.title ?? i.milestone}` : "",
  i.closed_by_pull_requests?.total_count ? "A pull request is linked" : "",
].filter(Boolean);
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
    return { whole, issues: all.map((i) => ({ issue: i.number, title: String(i.title ?? ""), body: String(i.body ?? ""), labels: (i.labels ?? []).map(plain), about: about(i), changed: i.updated_at })) };
  },
  /** The last word on an issue, and whether the one who wrote the issue has it. Null when there is none. It throws when it cannot be read. */
  async last(repo, { issue, comments, by }) {
    if (!comments) return null;
    const [owner, name] = repo.split("/");
    try {
      const r = await call("issue_read", { method: "get_comments", owner, repo: name, issue_number: issue, perPage: 1, page: comments });
      if (r.isError) throw new Error(said(r));
      const c = JSON.parse(said(r)).at(-1);
      return c ? { on: String(c.created_at ?? "").slice(0, 10), reporter: !!by && c.user?.login === by, bot: /\[bot\]$/.test(c.user?.login ?? ""), text: String(c.body ?? "").slice(0, 300) } : null;
    } catch { throw new Error("its comments could not be read"); }
  },
  async read(repo, issue) {
    const [owner, name] = repo.split("/");
    const r = await call("issue_read", { method: "get", owner, repo: name, issue_number: issue });
    if (r.isError) throw new Error(said(r).slice(0, 300) || "The server refused");
    const at = JSON.parse(said(r));
    // GitHub gives a pull request under the number of an issue, and closing one is another matter.
    if (at.pull_request || /\/pull\/\d+$/.test(at.html_url ?? "")) throw new Error("it is a pull request, and only issues are changed here");
    // GitHub leaves "labels" out where there are none, so that is no fault.
    if (at.number !== issue || typeof at.title !== "string" || !Array.isArray(at.labels ?? [])) throw new Error("The server gave something else than that issue");
    return { title: at.title, labels: [...(at.labels ?? []).map(plain), ...(/^closed$/i.test(at.state ?? "") ? [closed(at.state_reason)] : [])], about: about(at), mind: mind(at), comments: at.comments ?? 0, by: at.user?.login, changed: at.updated_at, shut: at.closed_at };
  },
  /** The tool puts the whole set in place of the one there was. Only what is to change is sent. */
  async write(repo, issue, to, was) {
    const [owner, name] = repo.split("/");
    const [now, then] = [to.find(isClosed), was.find(isClosed)];
    const what = { ...(same(to.filter((l) => !isClosed(l)), was.filter((l) => !isClosed(l))) ? {} : { labels: to.filter((l) => !isClosed(l)) }), ...(now === then ? {} : now ? { state: "closed", ...(reasonOf(now) === "unknown" ? {} : { state_reason: reasonOf(now) }) } : { state: "open" }) };
    const r = await call("issue_write", { method: "update", owner, repo: name, issue_number: issue, ...what });
    return r.isError ? { refused: said(r).slice(0, 300) || "The server refused" } : {};
  },
});
