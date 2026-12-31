/** Pictures of what a person sees: `node host/look.mjs <folder> [results saved by real.mjs]`. Uses the browser the docs are tested with. */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { createServer } from "vite";
import { VIEW } from "../src/show.mjs";
const { chromium } = createRequire(new URL("../../../apps/docs/package.json", import.meta.url))("@playwright/test");
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const out = process.argv[2] ?? "shots";
const client = new Client({ name: "look", version: "1" }, { capabilities: { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } } });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [at("../front.mjs"), process.execPath, at("../test/shop.mjs")] }));
const html = (await client.readResource({ uri: VIEW })).contents[0].text;
await client.callTool({ name: "list_invoices", arguments: { region: "EU" } });
const show = ({ question: _, ...args }) => client.callTool({ name: "show", arguments: args });
const saved = process.argv.slice(3);
const cases = saved.length ? Object.fromEntries(saved.map((f) => [f.split(/[\\/]/).pop().replace(".json", ""), JSON.parse(readFileSync(f, "utf8"))])) : {
  rank: { tool: "list_invoices", question: "Who owes us the most? Leave out drafts.", ask: { want: "rank", of: "amount_usd", how: "sum", by: "customer", where: [{ field: "status", not: ["draft"] }] } },
  trend: { tool: "list_invoices", question: "How did invoicing go by month?", ask: { want: "trend", of: "amount_usd", how: "sum", by: "date", grain: "month" } },
  all: { tool: "list_invoices", question: "Show me the invoices" },
};
const vite = await createServer({ root: at("."), logLevel: "error", server: { port: Number(process.env.PORT ?? 5207), strictPort: true } });
await vite.listen();
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
for (const [name, input] of Object.entries(cases)) {
  const result = input.result ?? (await show(input));
  if (result.isError) { console.log(name, "refused:", result.content[0].text.slice(0, 200)); continue; }
  for (const [width, dark] of [[760, false], [375, true]]) {
    const page = await browser.newPage({ viewport: { width, height: 1300 } });
    const bad = [];
    page.on("pageerror", (e) => bad.push(e.message));
    page.on("console", (m) => m.type() === "error" && bad.push(m.text()));
    await page.goto(`http://localhost:${process.env.PORT ?? 5207}/`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((x) => window.open_(x), { html, input, result, question: input.question, dark });
    await page.waitForTimeout(1500);
    const view = page.frameLocator("iframe");
    const wide = await page.frames()[1].evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await page.screenshot({ path: `${out}/show-${name}-${width}.png`, fullPage: false });
    console.log(name, width, "errors", bad.length ? bad : 0, "too wide by", wide, result.content[0].text.slice(0, 140));
    if (name === "rank" && !input.result) {
      await view.locator(".prg-ask-part").first().click();
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${out}/show-${name}-${width}-changed.png`, fullPage: false });
      console.log("  the assistant is told:", await page.evaluate(() => window.told));
    }
    await page.close();
  }
}
await Promise.all([browser.close(), vite.close(), client.close()]);
