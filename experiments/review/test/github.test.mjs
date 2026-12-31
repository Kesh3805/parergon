import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { FOR_VIEW, front } from "../src/front.mjs";
import { github, TOOLS } from "../src/github.mjs";
import { practice, REPO } from "../src/practice.mjs";

/** Stands in for GitHub's server: it wants a token, holds sessions, and can forget them or break off. */
async function hub(t) {
  const folder = mkdtempSync(join(tmpdir(), "review-hub-"));
  const repo = practice({ file: join(folder, "p.json"), rules: null });
  const [seen, sessions] = [[], new Map()];
  const at = { drop: "", writes: 0 };
  const http = createServer(async (req, res) => {
    seen.push(req.headers);
    if (req.headers.authorization !== "Bearer good") { res.writeHead(401, { "www-authenticate": 'Bearer error="invalid_token"' }).end("unauthorized"); return; }
    let body = "";
    for await (const c of req) body += c;
    const msg = body ? JSON.parse(body) : undefined;
    if (msg?.params?.name === "issue_write") at.writes++;
    if (at.drop && msg?.params?.name === at.drop) { at.drop = ""; req.socket.destroy(); return; }
    const id = req.headers["mcp-session-id"];
    if (id && !sessions.has(id)) { res.writeHead(404, { "content-type": "application/json" }).end('{"jsonrpc":"2.0","error":{"code":-32001,"message":"Session not found"},"id":null}'); return; }
    let transport = sessions.get(id);
    if (!transport) {
      transport = new StreamableHTTPServerTransport({ sessionIdGenerator: randomUUID, onsessioninitialized: (s) => { sessions.set(s, transport); } });
      await repo.server.close().catch(() => {});
      await repo.server.connect(transport);
    }
    await transport.handleRequest(req, res, msg);
  });
  await new Promise((r) => http.listen(0, "127.0.0.1", r));
  t.after(() => { http.closeAllConnections(); http.close(); });
  return { repo, seen, sessions, at, url: `http://127.0.0.1:${http.address().port}/mcp/`, folder };
}
async function app(t, { url, folder, token = "good" }) {
  const client = github({ token, url });
  const { server } = front({ client, html: () => "", folder: join(folder, "proposals"), only: [REPO], patience: 3000 });
  const chat = new Client({ name: "chat", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b); await chat.connect(a);
  t.after(() => client.close());
  return { chat, call: (name, args) => chat.callTool({ name, arguments: args }) };
}
const run = async (call, change) => {
  const p = (await call("propose_changes", { repo: REPO, changes: [change] }))._meta[FOR_VIEW];
  assert.ok(!(await call("sign_changes", { id: p.id, key: p.key, rows: p.rows.map((r) => ({ issue: r.issue, after: r.after })) })).isError);
  for (;;) { const s = JSON.parse((await call("look_at_changes", { id: p.id, key: p.key })).content[0].text); if (s.state === "done") return s.rows[0].end; await new Promise((r) => setTimeout(r, 20)); }
};

test("over the net it proposes, signs and writes, and asks for the needed tools only", async (t) => {
  const h = await hub(t);
  const { chat, call } = await app(t, h);
  assert.ok((await chat.listTools()).tools.some((x) => x.name === "list_issues"));
  assert.equal(await run(call, { issue: 101, add: ["bug"] }), "done");
  assert.deepEqual(h.repo.issue(101).labels, ["bug"]);
  assert.ok(h.seen.every((x) => x["x-mcp-tools"] === TOOLS.join(",")));
});
test("a token that is missing or refused is said in words, and is in none of them", async (t) => {
  const h = await hub(t);
  for (const [token, about] of [["", /no GitHub token/], ["secret-and-old", /did not take the token/]]) {
    const { chat, call } = await app(t, { ...h, token });
    assert.ok((await chat.listTools()).tools.some((x) => x.name === "propose_changes"));
    for (const r of [await call("propose_changes", { repo: REPO, changes: [{ issue: 101, add: ["bug"] }] }), await call("list_issues", { owner: "a", repo: "b" })]) {
      assert.ok(r.isError); assert.match(r.content[0].text, about); assert.doesNotMatch(r.content[0].text, /secret/);
    }
  }
});
test("a forgotten session is opened again", async (t) => {
  const h = await hub(t);
  const { call } = await app(t, h);
  assert.equal(await run(call, { issue: 101, add: ["bug"] }), "done");
  h.sessions.clear();
  assert.equal(await run(call, { issue: 102, add: ["bug"] }), "done");
});
test("a write that broke off is sent once, and is not called done", async (t) => {
  const h = await hub(t);
  const { call } = await app(t, h);
  h.at.drop = "issue_write";
  assert.equal(await run(call, { issue: 101, add: ["bug"] }), "unknown");
  assert.equal(h.at.writes, 1);
  assert.deepEqual(h.repo.issue(101).labels, []);
});
