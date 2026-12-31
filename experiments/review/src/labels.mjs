/** The one kind of change there is: labels on the issues of a repository, through the tools of GitHub's own server. */
export const READS = ["list_issues", "search_issues", "issue_read", "list_label", "get_label"];
const plain = (l) => String(typeof l === "object" && l ? l.name : l);
const low = (s) => s.toLowerCase();
/** GitHub takes "Bug" and "bug" for one label. */
export const has = (list, label) => list.some((l) => low(l) === low(label));
export const same = (a, b) => a.length === b.length && a.every((l) => has(b, l));
export const after = (before, add, remove) => [...before.filter((l) => !has(remove, l)), ...add.filter((l) => !has(before, l))];

const said = (r) => (r.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
/** `call(name, args)` asks the server. It throws when no answer came. */
export const labelsOf = (call) => ({
  /** The labels there are, or null where the server does not tell. GitHub makes a label that is not there without a word, so it matters. */
  async all(repo) {
    const [owner, name] = repo.split("/");
    try {
      const r = await call("list_label", { owner, repo: name });
      const at = r.isError ? null : JSON.parse(said(r));
      const list = Array.isArray(at) ? at : at?.labels;
      return Array.isArray(list) ? list.map(plain) : null;
    } catch { return null; }
  },
  async read(repo, issue) {
    const [owner, name] = repo.split("/");
    const r = await call("issue_read", { method: "get", owner, repo: name, issue_number: issue });
    if (r.isError) throw new Error(said(r).slice(0, 300) || "The server refused");
    const at = JSON.parse(said(r));
    if (at.number !== issue || !Array.isArray(at.labels ?? [])) throw new Error("The server gave something else than that issue");
    return { title: String(at.title ?? ""), labels: (at.labels ?? []).map(plain) };
  },
  /** The tool puts the whole set in place of the one there was. */
  async write(repo, issue, labels) {
    const [owner, name] = repo.split("/");
    const r = await call("issue_write", { method: "update", owner, repo: name, issue_number: issue, labels });
    return r.isError ? { refused: said(r).slice(0, 300) || "The server refused" } : {};
  },
});
