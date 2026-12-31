/** The whole of it with the made-up repository, for the tests. */
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { FOR_VIEW, front } from "../src/front.mjs";
import { practice, REPO, RULES } from "../src/practice.mjs";

export async function set({ trouble, now, rules = null } = {}) {
  const folder = mkdtempSync(join(tmpdir(), "review-"));
  const repo = practice({ file: join(folder, "practice.json"), trouble, rules });
  const behind = new Client({ name: "front", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await repo.server.connect(b); await behind.connect(a);
  const { server } = front({ client: behind, html: () => "", folder: join(folder, "proposals"), patience: 250, now });
  const app = new Client({ name: "chat", version: "1" });
  const [c, d] = InMemoryTransport.createLinkedPair();
  await server.connect(d); await app.connect(c);
  const call = (name, args) => app.callTool({ name, arguments: args });
  const page = async (name, p, more = {}) => { const r = await call(name, { id: p.id, key: p.key, ...more }); assert.ok(!r.isError, r.content[0].text); return JSON.parse(r.content[0].text); };
  const propose = async (...changes) => { const r = await call("propose_changes", { repo: REPO, changes }); return { r, p: r._meta?.[FOR_VIEW] }; };
  const sign = (p, rows = p.rows) => page("sign_changes", p, { rows: rows.map((r) => ({ issue: r.issue, after: r.after })) });
  const ended = async (p) => { for (let i = 0; i < 200; i++) { const s = await page("look_at_changes", p); if (s.state === "done") return s.rows; await new Promise((r) => setTimeout(r, 10)); } throw new Error("It did not end"); };
  const signed = async (p, rows) => { await sign(p, rows); return ended(p); };
  const undo = async (p) => { const r = await call("propose_undo", { id: p.id }); return { r, p: r._meta?.[FOR_VIEW] }; };
  const fresh = async () => { const t = (await call("whats_new", { repo: REPO })).content[0].text; return t.includes("\n") ? JSON.parse(t.slice(t.indexOf("\n"))).map((i) => i.issue) : []; };
  return { call, page, propose, sign, ended, signed, undo, fresh, repo };
}
export const no = (r, about) => { assert.ok(r.isError, "it was let through"); assert.match(r.content[0].text, about); };
