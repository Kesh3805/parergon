/** What a chat app is given: the reading tools of the server behind, as they are, and a few of its own. Every other tool is kept back. */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, CallToolResultSchema, ListResourcesRequestSchema, ListToolsRequestSchema, ReadResourceRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { labelsOf, READS } from "./labels.mjs";
import { createReview, isRefused, MOST } from "./review.mjs";

export const VIEW = "ui://parergon/review.html";
/** Where the page finds the proposal and its key. Not for the assistant. */
export const FOR_VIEW = "org.ostriumlabs.parergon/review";
const PAGE = "text/html;profile=mcp-app";
const page = { type: "object", properties: { id: { type: "string" }, key: { type: "string" } }, required: ["id", "key"] };
const forPage = { ui: { resourceUri: VIEW, visibility: ["app"] } };
const OURS = [
  {
    name: "propose_changes",
    title: "Propose changes",
    description: `Proposes changes to the labels of up to ${MOST} issues at once. It is the only way to change labels here, and it changes nothing by itself: the person sees all of them as one list in the chat, can edit it and leave some out, and signs it. Only what is signed is carried out.

Read the issues first, with whats_new when it is about sorting what came in. Then call this once with every change, and not once for each issue. Give only the labels to add and to remove. All others stay.

After it, say in a sentence or two what you propose and what you were unsure of. Do not write the list out again, and do not say that anything is changed.`,
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string", description: "owner/name" },
        fine: { type: "array", maxItems: 100, items: { type: "integer" }, description: "The issues you looked at that need no change. They are then not new any more" },
        again: { type: "boolean", description: "True only if the person now asks for something they turned down or undid before. Otherwise that is left out" },
        changes: { type: "array", maxItems: MOST, items: { type: "object", properties: { issue: { type: "integer", description: "Its number" }, add: { type: "array", items: { type: "string" } }, remove: { type: "array", items: { type: "string" } }, why: { type: "string", description: "The reason, in a few words" } }, required: ["issue"] } },
      },
      required: ["repo", "changes"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    _meta: { ui: { resourceUri: VIEW }, "ui/resourceUri": VIEW },
  },
  { name: "whats_new", title: "What is new", description: "The open issues of a repository that were in no signed list yet, or that were rewritten or commented on since. Use it to sort what came in, and not to look for one issue", inputSchema: { type: "object", properties: { repo: { type: "string", description: "owner/name" } }, required: ["repo"] }, annotations: { readOnlyHint: true } },
  { name: "open_changes", title: "Open changes", description: "Shows a proposal or its receipt again, such as one from another chat that still waits to be signed. Call check_changes without an id to find the id", inputSchema: { type: "object", properties: { id: { type: "string", description: "Of the proposal" } }, required: ["id"] }, annotations: { readOnlyHint: true }, _meta: { ui: { resourceUri: VIEW }, "ui/resourceUri": VIEW } },
  { name: "check_changes", title: "Check changes", description: "What became of a proposal: whether the person signed it, and how each change ended. Without an id it lists the latest ones, also from other chats", inputSchema: { type: "object", properties: { id: { type: "string", description: "Of the proposal" } } }, annotations: { readOnlyHint: true } },
  { name: "propose_undo", title: "Propose to undo", description: "Proposes to undo what was signed and carried out before, also in another chat or on another day. Like propose_changes it changes nothing by itself: the person sees the way back as a list, can edit it, and signs it. Only the labels that were changed then are turned round, and what people did to the issues since stays. Call check_changes without an id to find the id", inputSchema: { type: "object", properties: { id: { type: "string", description: "Of the proposal to undo" } }, required: ["id"] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }, _meta: { ui: { resourceUri: VIEW }, "ui/resourceUri": VIEW } },
  { name: "undo_changes", description: "For the page only", inputSchema: page, _meta: forPage },
  { name: "sign_changes", description: "For the page only", inputSchema: { ...page, properties: { ...page.properties, rows: { type: "array", items: { type: "object" } } }, required: ["id", "key", "rows"] }, _meta: forPage },
  { name: "keep_draft", description: "For the page only", inputSchema: { ...page, properties: { ...page.properties, rows: { type: "array", items: { type: "object" } } }, required: ["id", "key", "rows"] }, _meta: forPage },
  { name: "decline_changes", description: "For the page only", inputSchema: page, _meta: forPage },
  { name: "look_at_changes", description: "For the page only", inputSchema: page, _meta: forPage },
  { name: "stop_changes", description: "For the page only", inputSchema: page, _meta: forPage },
];
const say = (text, more = {}) => ({ content: [{ type: "text", text }], ...more });

/** `client` is connected to the server behind. `html` gives the page. */
export function front({ client, html, folder, only, patience = 20_000, now }) {
  const ask = (name, args) => client.request({ method: "tools/call", params: { name, arguments: args } }, CallToolResultSchema, { timeout: patience });
  const review = createReview({ on: labelsOf(ask), folder, only, now });
  const server = new Server({ name: "parergon-review", version: "0.0.0" }, { capabilities: { tools: {}, resources: {} } });

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const all = [];
    let cursor;
    // When the server behind is not there, such as with an old token, each call says so. A list that fails says nothing to anybody.
    try { do { const r = await client.listTools(cursor ? { cursor } : {}); all.push(...r.tools); cursor = r.nextCursor; } while (cursor); } catch (e) { process.stderr.write(`${e.message}\n`); return { tools: OURS }; }
    const missing = ["issue_read", "issue_write", "get_file_contents"].filter((n) => !all.some((t) => t.name === n));
    if (missing.length) throw new Error(`The server behind has no ${missing.join(" and no ")}, so nothing can be proposed. A token may lack the right to read and write issues and to read contents`);
    return { tools: [...all.filter((t) => READS.includes(t.name)), ...OURS] };
  });
  server.setRequestHandler(ListResourcesRequestSchema, () => ({ resources: [{ uri: VIEW, name: "Review", mimeType: PAGE }] }));
  server.setRequestHandler(ReadResourceRequestSchema, ({ params }) => {
    if (params.uri !== VIEW) throw new Error("There is no such page");
    return { contents: [{ uri: VIEW, mimeType: PAGE, text: html(), _meta: { ui: { prefersBorder: false, permissions: { clipboardWrite: {} } } } }] };
  });
  const does = {
    propose_changes: async (a) => {
      const { without, ...p } = await review.propose(a);
      const before = p.kept.filter((k) => k.when);
      const ruled = p.kept.filter((k) => !k.when);
      const kept = (before.length ? ` Left out, because the person turned it down or undid it before: ${before.map((k) => `${k.how} "${k.label}" at #${k.issue}`).join("; ")}.` : "") + (ruled.length ? ` The rules of this repository (.parergon.yml) took out: ${ruled.map((k) => `"${k.label}" at #${k.issue}, ${k.why === "new" ? "a new label" : "protected"}`).join("; ")}. Say so.` : "");
      const stay = [...new Set(p.kept.map((k) => k.issue))].filter((n) => !p.rows.some((r) => r.issue === n));
      return say(`Proposal ${p.id}: ${p.rows.length} change${p.rows.length === 1 ? "" : "s"} in ${p.repo} ${p.rows.length === 1 ? "is" : "are"} now before the person, to edit and sign. NOTHING IS CHANGED YET.${without ? ` ${without} of yours made no difference and ${without === 1 ? "is" : "are"} not in it.` : ""}${kept}${stay.length ? ` ${stay.map((n) => `#${n}`).join(", ")} ${stay.length === 1 ? "stays as it is" : "stay as they are"}, because one label in place of another is one change.` : ""} Do not propose them again, and do not wait. When the person asks how it went, call check_changes with "${p.id}".`, { _meta: { [FOR_VIEW]: p } });
    },
    propose_undo: async (a) => {
      const { without, ...p } = await review.undo(a);
      const { unsure } = p;
      return say(`Proposal ${p.id} would undo ${p.undoes} in ${p.rows.length} issue${p.rows.length === 1 ? "" : "s"} and is now before the person, to edit and sign. NOTHING IS UNDONE YET.${without ? ` In ${without} more there is nothing left to undo.` : ""}${unsure.length ? ` How ${unsure.map((n) => `#${n}`).join(", ")} ended was never known, so ${unsure.length === 1 ? "it is" : "they are"} not in it. Say so.` : ""} When the person asks how it went, call check_changes with "${p.id}".`, { _meta: { [FOR_VIEW]: p } });
    },
    whats_new: async (a) => {
      const { issues, ...n } = await review.news(a);
      const head = `${issues.length + n.more} of ${n.open}${n.whole ? "" : " or more"} open issues are new or changed since they were last in a signed list.${n.waiting ? ` ${n.waiting} are in a proposal that still waits for the person: call check_changes without an id.` : ""}${n.more ? ` These are the newest ${issues.length}. The others come after these are signed.` : ""}`;
      return say(issues.length ? `${head}\n${JSON.stringify(issues)}` : head);
    },
    open_changes: (a) => { const p = review.reopen(a); return say(`Proposal ${p.id} is shown to the person${p.state === "open" ? ", to edit and sign. NOTHING IS CHANGED YET" : ""}.\n${review.tell(a)}`, { _meta: { [FOR_VIEW]: p } }); },
    undo_changes: async (a) => say(JSON.stringify(await review.undoSigned(a))),
    check_changes: (a) => say(review.tell(a)),
    sign_changes: async (a) => { const { ended, ...p } = await review.sign(a); ended.catch((e) => process.stderr.write(`${e.stack}\n`)); return say(JSON.stringify(p)); },
    keep_draft: (a) => say(JSON.stringify(review.draft(a))),
    decline_changes: (a) => say(JSON.stringify(review.decline(a))),
    look_at_changes: (a) => say(JSON.stringify({ ...review.look(a), told: review.tell(a) })),
    stop_changes: (a) => say(JSON.stringify(review.stop(a))),
  };
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    const own = Object.hasOwn(does, params.name) && does[params.name];
    if (own) {
      try { return await own(params.arguments ?? {}); } catch (e) {
        if (!isRefused(e)) process.stderr.write(`${e.stack}\n`);
        return say(`${e.message}.`, { isError: true });
      }
    }
    // Only what is known to read goes through. A server's own word that a tool only reads is not taken for it.
    if (!READS.includes(params.name)) return say(`"${params.name}" is kept back here. Labels are changed with propose_changes.`, { isError: true });
    try { return await client.request({ method: "tools/call", params }, CallToolResultSchema, { timeout: 60_000 }); } catch (e) { return say(`${e.message.replace(/\.$/, "")}.`, { isError: true }); }
  });
  return { server, review };
}
