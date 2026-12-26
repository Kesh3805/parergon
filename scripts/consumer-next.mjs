/**
 * The README of @parergon/react, followed to the letter in a new Next.js app: installed by name, built for
 * production, and opened in a browser that has another language and time zone than the server.
 *
 *   node scripts/consumer-next.mjs        after `pnpm build`. PW_CHANNEL picks the browser: chrome, or msedge
 */
import { execSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { registry } from "./registry.mjs";
import { release } from "./release.mjs";

const root = resolve(import.meta.dirname, "..");
const { chromium } = createRequire(join(root, "apps/landing/package.json"))("@playwright/test");
const work = mkdtempSync(join(tmpdir(), "parergon-next-"));
const app = join(work, "app-dir");
const write = (path, text) => (mkdirSync(dirname(join(app, path)), { recursive: true }), writeFileSync(join(app, path), text));
const run = (command) => {
  try {
    return execSync(command, { cwd: app, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_PATH: "", NEXT_TELEMETRY_DISABLED: "1" } });
  } catch (e) {
    throw new Error(`${command}\n${e.stdout}\n${e.stderr}`);
  }
};
const check = (what, ok, detail = "") => {
  if (!ok) throw new Error(`${what}: no. ${detail}`);
  console.log(`  ok  ${what}`);
};
let ours, server, browser;

try {
  mkdirSync(app);
  const packages = release(join(work, "npm"));
  ours = await registry(work, packages);
  write(".npmrc", `@parergon:registry=${ours.url}\n`);
  write("package.json", JSON.stringify({ name: "a-stranger", private: true, dependencies: { "@parergon/react": "alpha", next: "16.5.3", react: "19.3.1", "react-dom": "19.3.1" }, devDependencies: { typescript: "5.9.3", "@types/node": "^24.19.5", "@types/react": "19.3.3", "@types/react-dom": "19.3.0" } }));

  const blocks = [...readFileSync(join(root, "packages/react/README.md"), "utf8").matchAll(/```tsx\n\/\/ (\S+)\n([\s\S]*?)```/g)];
  check("the README has its three files", blocks.map((b) => b[1]).join() === "answer.tsx,page.tsx,ours.tsx");
  for (const [, name, text] of blocks) write(`app/orders/${name}`, text);
  write("app/orders/orders.ts", `export const getOrders = async () => ({ currency: "USD", orders: [{ id: "o_1", customer: "Acme", placedAt: "2026-12-20T23:30:00Z", total: 1250.5 }, { id: "o_2", customer: "Birch", placedAt: "2026-12-21T04:10:00Z", total: 310.25 }] });\n`);
  write("app/orders/data-table.tsx", `import type { ReactNode } from "react";
export const DataTable = ({ caption, rows, columns }: { caption?: string; rows: Record<string, unknown>[]; columns: { key: string; header: string; cell: (value: unknown) => ReactNode }[] }) => (
  <table><caption>{caption}</caption><thead><tr>{columns.map((c) => <th key={c.key}>{c.header}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{columns.map((c) => <td key={c.key}>{c.cell(r[c.key])}</td>)}</tr>)}</tbody></table>
);\n`);
  write("app/layout.tsx", `import Link from "next/link";
import type { ReactNode } from "react";
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en"><body><nav><Link href="/orders">Orders</Link> <Link href="/ours">Ours</Link> <Link href="/whole">Whole</Link></nav>{children}</body></html>; }\n`);
  write("app/page.tsx", `export default function Page() { return <h1>Home</h1>; }\n`);
  write("app/ours/page.tsx", `import { getOrders } from "../orders/orders";\nimport { Ours } from "../orders/ours";\nexport const dynamic = "force-dynamic";\nexport default async function Page() { return <Ours result={await getOrders()} />; }\n`);
  // A route on the server makes a desk. From an entry with components in it, Next.js would refuse.
  write("app/api/ask/route.ts", `import { createDesk } from "@parergon/react/ask/server";\nexport const dynamic = "force-dynamic";\nexport const GET = () => Response.json({ answers: typeof createDesk({ messages: [], today: "2026-12-26" }).tool.execute });\n`);
  // Everything readResult says, handed from the server to the browser in one piece.
  write("app/whole/page.tsx", `import { readResult } from "@parergon/react/describe";\nimport { getOrders } from "../orders/orders";\nimport { Show } from "./show";\nexport const dynamic = "force-dynamic";\nexport default async function Page() { return <Show read={readResult(await getOrders())} />; }\n`);
  write("app/whole/show.tsx", `"use client";\nimport type { ReadResult } from "@parergon/react/describe";\nimport { Answer } from "../orders/answer";\nexport const Show = ({ read }: { read: ReadResult }) => <Answer data={read.data} descriptors={read.descriptors} />;\n`);

  run("npm install --no-audit --no-fund --loglevel=error");
  check("installs by name", true);
  run("npx next build");
  check("types hold and it builds for production", true);

  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "0"], { cwd: app, env: { ...process.env, TZ: "UTC" }, stdio: ["ignore", "pipe", "pipe"] });
  const said = [];
  server.stderr.on("data", (d) => said.push(String(d)));
  const base = await new Promise((r, no) => {
    let text = "";
    server.stdout.on("data", (d) => { text += d; const at = /http:\/\/localhost:\d+/.exec(text); if (at && /Ready/.test(text)) r(at[0]); });
    server.once("exit", () => no(new Error(`Next.js stopped\n${said.join("")}`)));
  });
  check("a route on the server can make a desk", (await (await fetch(`${base}/api/ask`)).json()).answers === "function");
  browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome" });
  const page = await (await browser.newContext({ locale: "de-DE", timezoneId: "Asia/Kolkata" })).newPage();
  const wrong = [];
  page.on("pageerror", (e) => wrong.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.location().url.endsWith("favicon.ico") && wrong.push(m.text()));
  const figures = async () => {
    await page.getByRole("cell", { name: "$1,250.50" }).first().waitFor({ state: "attached" });
    return page.locator("table").first().innerText();
  };
  for (const path of ["/orders", "/ours", "/whole"]) {
    const html = await (await fetch(base + path)).text();
    check(`${path} has its figures before any script runs`, html.includes("$1,250.50") && html.includes("Dec 20, 2026, 23:30 UTC"), html.slice(0, 600));
    await page.goto(base + path, { waitUntil: "networkidle" });
    const loaded = await figures();
    await page.goto(base);
    await page.getByRole("link", { name: path.slice(1), exact: false }).first().click();
    await page.waitForURL(base + path);
    check(`${path} is the same when opened and when gone to by a link`, (await figures()) === loaded);
    check(`${path} is taken over by the browser with no error`, wrong.length === 0, wrong.join("\n"));
  }
  check("the server had nothing to say either", said.length === 0, said.join(""));

  write("app/orders/answer.tsx", blocks[0][2].replace('"use client";\n', ""));
  let refused = "";
  try { run("npx next build"); } catch (e) { refused = e.message; }
  check(`without "use client" the build stops and says why`, /createAnswer\(\) from the server/.test(refused), refused.slice(-600));
  console.log("\nThe README works in Next.js.");
} finally {
  await browser?.close();
  server?.kill();
  ours?.stop();
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
