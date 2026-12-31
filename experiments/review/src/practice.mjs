/** A repository to practise on: made up, kept in a file, and with the tools of GitHub's server that are needed, by the same names. */
import * as box from "#box";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

export const REPO = "harbour-notes/app";
const ISSUES = [
  ["App closes when a note has more than 200 pictures", "Happens each time on Android 15. The note cannot be opened again.", []],
  ["Typo on the pricing page: 'anually'", "Should be 'annually'.", []],
  ["Notes are gone after signing in on a second phone", "All 340 notes were missing. They came back a day later. Very scary.", ["needs-info"]],
  ["Dark mode for the editor", "Please. My eyes.", []],
  ["Search does not find words with an accent", "'cafe' does not find 'café'.", ["bug"]],
  ["How do I export everything as Markdown?", "I looked in the settings and could not find it.", []],
  ["Sync stops for good after the phone was offline", "Only signing out and in again helps. Edits made meanwhile are lost.", []],
  ["Docs: the link to the API guide leads nowhere", "404 on /docs/api-guide.", []],
  ["Let me pin a note to the top", "Every other app has it.", []],
  ["Shared notes can be read by anyone with an old link", "I took back access and the link still works without signing in.", ["question", "security"]],
  ["Button says 'Sumbit'", "On the feedback page.", []],
  ["Editor loses the last sentence when I switch apps fast", "About one time in ten. iPhone 15.", []],
  ["Support for tables", "At least simple ones.", ["enhancement"]],
  ["Crash on start after the update to 4.2", "White screen, then closed. Four people in our office have it.", []],
  ["Can I use it on two computers?", "Do I need two plans?", []],
  ["The keyboard covers the last line on small phones", "iPhone SE.", []],
  ["Add a word count", "Would help for school.", []],
  ["Charged twice this month", "Two payments of $9 on the same day.", ["question"]],
  ["Docs do not say how to restore a deleted note", "The bin is mentioned once and never explained.", []],
  ["Scrolling stutters in long notes", "Over 5,000 words or so.", []],
  ["Offer Portuguese", "I can help translate.", []],
  ["Password reset mail never arrives", "Tried with three addresses. I am locked out.", []],
  ["Emoji in a title breaks the sharing link", "The link ends at the emoji.", ["bug"]],
  ["Is there a family plan?", "We are five.", []],
  ["Reminder rings an hour late since the clocks changed", "Missed an appointment.", []],
  ["Allow a custom font", "Mainly for dyslexia. OpenDyslexic would be great.", []],
  ["Screenshots in the README show the old design", "From version 2.", []],
  ["Undo removes the whole paragraph and not the last word", "Since 4.1.", []],
  ["Import from Evernote ends at 1,000 notes", "No message. The rest is just not there.", []],
  ["Widget for the home screen", "To add a note with one tap.", ["enhancement"]],
  ["Screen reader says 'button' for all toolbar buttons", "I cannot use the editor with TalkBack.", []],
  ["Feature idea: notes by voice", "While driving.", []],
  ["'Last edited' shows tomorrow's date", "I am in Auckland.", []],
  ["Attachments over 25 MB fail without a message", "The bar gets to 100% and then nothing.", []],
  ["Where can I see my invoices?", "Need them for taxes.", []],
  ["The tour cannot be skipped", "It comes again on each new device.", []],
  ["Two people editing one note: one of them loses the changes", "We lost meeting notes for an hour of work.", []],
  ["Docs example uses a function that was removed", "`notes.fetchAll` is gone since 4.0.", []],
  ["Link previews are blank", "For every site I tried.", ["bug", "needs-info"]],
  ["Sort by date made", "Now it is only by date changed.", []],
].map(([title, body, labels], i) => ({ number: 101 + i, title, body, state: "OPEN", labels }));
/** When each was last touched, who has it, and what was said. The older half went quiet long ago. */
const TALK = {
  104: [["ines-h", "Any news on this?", "2025-11-20"]],
  113: [["harbour-team", "Tables came with version 4.0. Does that do it for you?", "2025-09-02"]],
  117: [],
  121: [["harbour-team", "Which kind, Brazil or Portugal?", "2025-08-11"], ["lia-p", "Brazil. I can start next week, just tell me where.", "2025-08-12"]],
  126: [["harbour-team", "You can choose OpenDyslexic since 4.1, under Reading.", "2025-10-05"]],
  132: [["harbour-team", "We talked about it and will not build this.", "2025-07-19"]],
};
const QUIET = [104, 109, 113, 117, 121, 126, 130, 132, 136, 140];
const more = (i) => {
  const talk = TALK[i.number] ?? [];
  const on = talk.at(-1)?.[2] ?? (QUIET.includes(i.number) ? `2025-06-${String(i.number - 100).padStart(2, "0").slice(-2).replace(/^[3-9]/, "2")}` : "2026-12-01");
  return { user: { login: talk.find(([who]) => who !== "harbour-team")?.[0] ?? "a-reader" }, created_at: "2025-06-01T08:00:00Z", updated_at: `${on}T08:00:00Z`, comments: talk.length, assignees: i.number === 109 ? [{ login: "sam" }] : [], ...i };
};
/** What comes in after the first list was signed, so that there is something new to look at. */
const LATER = [
  ["App forgets the folder I was in", "Every start opens 'All notes' again.", []],
  ["Export to PDF cuts off wide pictures", "The right third is missing.", []],
  ["Could notes be locked with a fingerprint?", "Some of mine are private.", []],
].map(([title, body, labels], i) => ({ number: 141 + i, title, body, state: "OPEN", labels }));
const LABELS = ["bug", "enhancement", "question", "documentation", "needs-info", "priority: high", "priority: low", "security"];
/** What a repository can say in `.parergon.yml`. */
export const RULES = `version: 1
limits:
  changes: 40          # in one proposal
protect:
  labels: [security]   # only people add or remove these
new_labels: false      # only labels the repository has
review:
  expires_in: 8h       # an old proposal cannot be signed
`;

const TOOLS = [
  { name: "list_issues", description: `List the issues of a repository. Here there is one, ${REPO}. It is made up, for practice`, inputSchema: { type: "object", properties: { owner: { type: "string" }, repo: { type: "string" }, state: { type: "string", enum: ["OPEN", "CLOSED"] }, perPage: { type: "number" }, after: { type: "string", description: "The endCursor of the page before" } }, required: ["owner", "repo"] }, annotations: { readOnlyHint: true } },
  { name: "issue_read", description: "Get one issue", inputSchema: { type: "object", properties: { method: { type: "string", enum: ["get", "get_comments"] }, owner: { type: "string" }, repo: { type: "string" }, issue_number: { type: "number" } }, required: ["method", "owner", "repo", "issue_number"] }, annotations: { readOnlyHint: true } },
  { name: "list_label", description: "List the labels of a repository", inputSchema: { type: "object", properties: { owner: { type: "string" }, repo: { type: "string" } }, required: ["owner", "repo"] }, annotations: { readOnlyHint: true } },
  { name: "get_file_contents", description: "Get a file", inputSchema: { type: "object", properties: { owner: { type: "string" }, repo: { type: "string" }, path: { type: "string" } }, required: ["owner", "repo", "path"] }, annotations: { readOnlyHint: true } },
  { name: "issue_write", description: "Create or update an issue", inputSchema: { type: "object", properties: { method: { type: "string" }, owner: { type: "string" }, repo: { type: "string" }, issue_number: { type: "number" }, labels: { type: "array", items: { type: "string" } }, state: { type: "string", enum: ["open", "closed"] }, state_reason: { type: "string" } }, required: ["method", "owner", "repo"] } },
];

/** `pause` is how long a write takes, so that it is seen at work. `trouble` is for tests: what a write to an issue does. */
export function practice({ file, pause = 0, trouble = {}, rules = RULES, grows = false, more: extra = [] }) {
  let yml = rules;
  let issues = box.has(file) ? JSON.parse(box.read(file)) : structuredClone(ISSUES);
  issues = issues.map(more);
  if (grows && box.has(file) && !issues.some((i) => i.number === LATER[0].number)) {
    issues.push(...structuredClone(LATER).map(more));
    Object.assign(issues.find((i) => i.number === 104), { body: "Please. My eyes. Even a dim one would do.", updated_at: "2026-12-20T08:00:00Z" });
    box.write(file, JSON.stringify(issues));
  }
  const page = (list, field, a) => { const from = Number(a.after ?? 0); const to = from + (a.perPage ?? 30); return json({ [field]: list.slice(from, to), totalCount: list.length, pageInfo: { hasNextPage: to < list.length, endCursor: String(to) } }); };
  const server = new Server({ name: "practice-repository", version: "1.0.0" }, { capabilities: { tools: {} } });
  const writes = [];
  const hooks = {};
  const json = (v) => ({ content: [{ type: "text", text: JSON.stringify(v) }] });
  const no = (text) => ({ content: [{ type: "text", text }], isError: true });
  server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: TOOLS }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params: { name, arguments: a = {} } }) => {
    if (`${a.owner}/${a.repo}` !== REPO) return no(`There is only ${REPO} here`);
    if (name === "list_issues") return page([...issues].reverse().filter((i) => !a.state || i.state === a.state), "issues", a);
    if (name === "list_label") return page([...LABELS, ...extra].filter((l) => !hooks.gone?.includes(l)).map((l) => ({ name: l })), "labels", a);
    if (name === "get_file_contents") {
      if (yml instanceof Error) return no(yml.message);
      if (a.path !== ".parergon.yml" || yml === null) return no("Failed to get file contents. The path does not point to a file or directory, or the file does not exist in the repository.");
      return { content: [{ type: "text", text: "successfully downloaded text file" }, { type: "resource", resource: { uri: `repo://${REPO}/contents/.parergon.yml`, mimeType: "text/plain; charset=utf-8", text: yml } }] };
    }
    const issue = issues.find((i) => i.number === a.issue_number);
    if (!issue) return no("Not Found");
    if (name === "issue_read" && a.method === "get_comments" && hooks.mute) return no("Bad gateway");
    if (name === "issue_read" && a.method === "get_comments") { const [n, at] = [a.perPage ?? 30, a.page ?? 1]; return json((TALK[issue.number] ?? []).slice((at - 1) * n, at * n).map(([login, body, on]) => ({ body, user: { login }, created_at: `${on}T08:00:00Z` }))); }
    if (name === "issue_read") { await hooks.read?.(issue, writes); return hooks.blind?.(issue, writes) ? no("Bad gateway") : json(issue); }
    if (name !== "issue_write" || a.method !== "update") return no("Not here");
    writes.push({ issue: a.issue_number, labels: a.labels, ...(a.state ? { state: a.state, reason: a.state_reason } : {}) });
    const how = trouble[a.issue_number];
    if (how === "overtaken") { issue.labels = a.labels; return no("Conflict"); }
    if (how === "refuse") return no("Resource not accessible by personal access token");
    if (how === "silent") return new Promise(() => {});
    if (pause) await new Promise((r) => setTimeout(r, pause));
    if (a.labels) issue.labels = a.labels;
    if (a.state) { issue.state = a.state.toUpperCase(); issue.state_reason = a.state === "open" ? "reopened" : a.state_reason; issue.closed_at = a.state === "open" ? undefined : new Date().toISOString(); }
    box.write(file, JSON.stringify(issues));
    hooks.wrote?.(issue);
    if (how === "silent after") return new Promise(() => {});
    return json({ id: String(issue.number), url: `https://example.com/${REPO}/issues/${issue.number}` });
  });
  return { server, writes, hooks, rule: (text) => { yml = text; }, issue: (n) => issues.find((i) => i.number === n), all: () => issues };
}
