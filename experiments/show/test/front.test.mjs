import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { pick, spread } from "../src/shape.mjs";
import { createShow, FOR_VIEW, VIEW } from "../src/show.mjs";

const [front, shop] = ["../front.mjs", "./shop.mjs"].map((p) => fileURLToPath(new URL(p, import.meta.url)));
const open = async (args, ui = true) => {
  const client = new Client({ name: "test", version: "1" }, { capabilities: ui ? { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } } : {} });
  await client.connect(new StdioClientTransport({ command: process.execPath, args }));
  return client;
};
let plain, fronted, old;
before(async () => { [plain, fronted, old] = await Promise.all([open([shop]), open([front, process.execPath, shop]), open([front, process.execPath, shop], false)]); });
after(() => Promise.all([plain, fronted, old].map((c) => c.close())));
const call = (c, name, args = {}) => c.callTool({ name, arguments: args });

test("every tool and every result of the server is as it was", async () => {
  const [was, is] = await Promise.all([plain.listTools(), fronted.listTools()]);
  assert.deepEqual(is.tools.slice(0, -1), was.tools);
  assert.equal(is.tools.at(-1).name, "show");
  for (const [name, args] of [["list_invoices", { region: "EU" }], ["get_note", {}], ["break", {}]]) assert.deepEqual(await call(fronted, name, args), await call(plain, name, args));
});
test("a chat app without such pages sees the server and nothing else", async () => assert.deepEqual(await old.listTools(), await plain.listTools()));
test("the page is there, and needs nothing from outside", async () => {
  assert.ok((await fronted.listResources()).resources.some((r) => r.uri === VIEW));
  const { contents: [page] } = await fronted.readResource({ uri: VIEW });
  assert.equal(page.mimeType, "text/html;profile=mcp-app");
  assert.doesNotMatch(page.text.slice(0, 2000), /<(script|link)[^>]+(src|href)=/);
});
test("figures are worked out from the rows, and the rows behind them are not told to the model", async () => {
  const r = await call(fronted, "show", { tool: "list_invoices", ask: { want: "rank", of: "amount_usd", how: "sum", by: "customer", where: [{ field: "status", not: ["draft"] }] } });
  assert.ok(!r.isError, r.content[0].text);
  const rows = JSON.parse((await call(plain, "list_invoices", { region: "EU" })).content[0].text).invoices.filter((x) => x.status !== "draft");
  const sums = Object.values(Object.groupBy(rows, (x) => x.customer)).map((g) => g.reduce((n, x) => n + x.amount_usd, 0));
  assert.match(r.content[0].text.replaceAll(",", ""), new RegExp(String(Math.max(...sums)).replace(".", "\\.")));
  assert.doesNotMatch(r.content[0].text, /INV-/);
  assert.equal(r._meta[FOR_VIEW].kind, "answer");
});
test("without an ask, all of the result is laid out", async () => assert.equal((await call(fronted, "show", { tool: "list_invoices" }))._meta[FOR_VIEW].kind, "result"));
test("a field that is not there is refused, with what is there", async () => {
  const r = await call(fronted, "show", { tool: "list_invoices", ask: { want: "rank", of: "profit", by: "customer" } });
  assert.ok(r.isError);
  assert.match(r.content[0].text, /amount_usd/);
  assert.doesNotMatch(r.content[0].text, /\/data/);
});
test("words, a failure and a tool nobody called are not shown", async () => {
  for (const tool of ["get_note", "break", "nothing"]) assert.ok((await call(fronted, "show", { tool })).isError);
});
test("two calls are never confused: it asks which is meant", async () => {
  await call(fronted, "list_invoices", { region: "US" });
  const r = await call(fronted, "show", { tool: "list_invoices" });
  assert.ok(r.isError);
  assert.match(r.content[0].text, /"region":"EU"[\s\S]*"region":"US"/);
  const us = await call(fronted, "show", { tool: "list_invoices", with: { region: "US" } });
  assert.match(JSON.stringify(us._meta[FOR_VIEW].data), /INV-US/);
  assert.doesNotMatch(JSON.stringify(us._meta[FOR_VIEW].data), /INV-EU/);
});
test("fields can be named, and one that no list has is refused with those there are", async () => {
  const good = await call(fronted, "show", { tool: "list_invoices", with: { region: "EU" }, fields: ["customer", "amount_usd"] });
  assert.deepEqual(good._meta[FOR_VIEW].fields, ["customer", "amount_usd"]);
  const bad = await call(fronted, "show", { tool: "list_invoices", with: { region: "EU" }, fields: ["customer", "profit"] });
  assert.ok(bad.isError);
  assert.match(bad.content[0].text, /"profit"[\s\S]*amount_usd/);
});
test("a result is put in shape without a value being changed", () => {
  const areas = Object.fromEntries(["AK", "CA", "FL", "GA", "ID", "NC", "NV", "PK", "WA"].map((k, i) => [k, i * 7]));
  assert.deepEqual(spread({ areas }).areas[1], { area: "CA", count: 7 });
  const few = { totals: { land: 1, sea: 2 } };
  assert.equal(spread(few), few);
  const rows = [{ name: "A", photo: "https://x.test/a.webp", link: "https://x.test/a" }];
  assert.deepEqual(pick({ rows }), { rows: [{ name: "A", link: "https://x.test/a" }] });
  assert.deepEqual(pick({ total: 1, rows }, ["link", "name"]), { rows: [{ link: "https://x.test/a", name: "A" }] });
});
test("the name a chat app gives a tool is understood, and never taken for another", async () => {
  const s = createShow();
  s.keep("list", {}, { content: [{ type: "text", text: JSON.stringify({ rows: [{ team: "A", n: 2 }, { team: "B", n: 5 }, { team: "A", n: 4 }] }) }] });
  const ask = { want: "rank", of: "n", how: "sum", by: "team" };
  assert.ok(!s.show({ tool: "mcp__shop__list", ask }).isError);
  assert.ok(s.show({ tool: "get_list", ask }).isError);
});
test("the assistant is told every figure that is drawn, so that it need not guess one", async () => {
  const s = createShow();
  s.keep("list", {}, { content: [{ type: "text", text: JSON.stringify({ rows: "ABCDE".split("").map((team, i) => ({ team, n: 100 + i * 7 })) }) }] });
  const r = s.show({ tool: "list", ask: { want: "rank", of: "n" } });
  assert.ok(!r.isError, r.content[0].text);
  for (const n of [100, 107, 114, 121, 128]) assert.match(r.content[0].text, new RegExp(`\\b${n}\\b`));
});
test("a share with no figure named counts the rows", () => {
  const s = createShow();
  s.keep("list", {}, { content: [{ type: "text", text: JSON.stringify({ tickets: [{ id: "T1", state: "open" }, { id: "T2", state: "closed" }, { id: "T3", state: "open" }, { id: "T4", state: "open" }] }) }] });
  const r = s.show({ tool: "list", ask: { want: "share", by: "state" } });
  assert.ok(!r.isError, r.content[0].text);
  assert.deepEqual(r._meta[FOR_VIEW].answer.message.data.items.map((x) => [x.name, x.value]), [["open", 3], ["closed", 1]]);
  console.log(r.content[0].text, JSON.stringify(Object.values(r._meta[FOR_VIEW].answer.message.parts[1].surface.nodes)[0].props));
});
