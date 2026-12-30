/**
 * Installs the Angular package as a stranger would: the files that go to npm, by name, in a new Angular CLI app outside
 * this repository. On the oldest Angular it says it works with and on the newest, with server rendering.
 *
 *   node scripts/consumer-angular.mjs        after `pnpm build`
 */
import { exec, spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { registry } from "./registry.mjs";
import { release } from "./release.mjs";

const root = resolve(import.meta.dirname, "..");
const work = mkdtempSync(join(tmpdir(), "parergon-angular-"));
const run = (command, cwd) => new Promise((done, no) => exec(command, { cwd, maxBuffer: 1 << 26, env: { ...process.env, NODE_PATH: "", NG_CLI_ANALYTICS: "false", CI: "1" } }, (error, out, err) => (error ? no(new Error(`${command}\n${out}\n${err}`)) : done(out + err))));
const NEWEST = JSON.parse(readFileSync(join(root, "packages/angular/package.json"), "utf8")).devDependencies["@angular/core"];

const APP = `import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { defaultCatalog, ParergonMessage } from "@parergon/angular";
import { agentCatalog } from "@parergon/angular/agents";
import { extraCatalog } from "@parergon/angular/extras";
import { ParergonExperience } from "@parergon/angular/experience";
import { ParergonGrid, type GridField } from "@parergon/angular/grid";
import { businessCatalog } from "@parergon/angular/packs";

const node = (id: string, type: string, props: object, children?: string[]) => ({ [id]: { id, type, props, ...(children ? { children } : {}) } });

@Component({
  selector: "app-root",
  imports: [ParergonExperience, ParergonMessage, ParergonGrid],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: \`<parergon-experience profile="balanced"><parergon-message [message]="answer" [data]="data()" [catalog]="catalog" (diagnostic)="said.push($event.code)" /><parergon-grid id="g" title="Orders" [data]="data().orders" [fields]="fields" /></parergon-experience><button id="more" (click)="more()">More</button>\`,
})
export class App {
  readonly catalog = { ...defaultCatalog, ...extraCatalog, ...businessCatalog, ...agentCatalog };
  readonly said: string[] = [];
  readonly fields: readonly GridField[] = [{ key: "item", label: "Item", semantic: "category" }, { key: "total", label: "Total", semantic: "money", unit: "USD" }];
  readonly data = signal({ orders: [{ item: "Tea", total: 700 }, { item: "Jam", total: 500 }], bill: { store: "Fernhill", currency: "USD", items: [{ name: "Socks", price: 18, quantity: 2 }] } });
  readonly answer = { id: "m", status: "complete", parts: [{ type: "text", id: "t", text: "**Hello** there" }, { type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "root", nodes: {
    ...node("root", "Stack", {}, ["kpi", "total", "bill"]),
    ...node("kpi", "Kpi", { label: "Orders", unit: "USD", value: { path: "/orders", pipe: [{ sum: "total" }] } }),
    ...node("total", "Total", { label: "All orders", parts: { path: "/orders" }, name: "item", value: "total", unit: "USD" }),
    ...node("bill", "Receipt", { data: { path: "/bill" } }),
  } } }, { type: "surface", id: "typed", surface: { id: "typed", revision: 0, rootId: "bad", nodes: node("bad", "Kpi", { label: "Typed", unit: "USD", value: 987654 }) } }] };
  more() {
    this.data.update((d) => ({ ...d, orders: [...d.orders, { item: "Milk", total: 300 }] }));
  }
}
`;

async function stranger(angular, registryUrl, own, port) {
  const { version } = own;
  const say = (what, ok, detail = "") => {
    if (!ok) throw new Error(`Angular ${angular}: ${what}: no. ${detail}`);
    console.log(`  ok  Angular ${angular}: ${what}${detail ? ` (${detail})` : ""}`);
  };
  const app = join(work, angular);
  mkdirSync(join(app, "src"), { recursive: true });
  const write = (path, text) => writeFileSync(join(app, path), typeof text === "string" ? text : JSON.stringify(text, null, 2));
  write(".npmrc", `@parergon:registry=${registryUrl}\n`);
  const ng = (names) => Object.fromEntries(names.map((n) => [`@angular/${n}`, angular]));
  write("package.json", { name: "a-stranger", private: true, type: "module", dependencies: { ...ng(["common", "compiler", "core", "platform-browser", "platform-server", "router"]), "@angular/ssr": `~${angular.replace(/\.\d+$/, ".0")}`, "@parergon/angular": "alpha", rxjs: "^7.8.0", tslib: "^2.8.0" }, devDependencies: { "@angular/build": `~${angular.replace(/\.\d+$/, ".0")}`, "@angular/cli": `~${angular.replace(/\.\d+$/, ".0")}`, "@angular/compiler-cli": angular, "@types/node": "^24.0.0", typescript: "~6.0.0" } });
  write("angular.json", { version: 1, cli: { analytics: false }, projects: { app: { projectType: "application", root: "", sourceRoot: "src", architect: { build: { builder: "@angular/build:application", options: { browser: "src/main.ts", server: "src/main.server.ts", allowedCommonJsDependencies: ["extend"], outputMode: "static", tsConfig: "tsconfig.json", index: "src/index.html", styles: ["styles", "grid", "experience", "extras", "packs", "agents", "ask"].map((s) => `@parergon/angular/${s}.css`) }, configurations: { production: { budgets: [] } }, defaultConfiguration: "production" } } } } });
  write("tsconfig.json", { compilerOptions: { strict: true, target: "ES2022", module: "preserve", moduleResolution: "bundler", skipLibCheck: false, types: ["node"], lib: ["ES2022", "DOM", "DOM.Iterable"] }, angularCompilerOptions: { strictTemplates: true }, include: ["src/**/*.ts"] });
  write("src/index.html", `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>A stranger's app</title><base href="/"></head><body><app-root></app-root></body></html>`);
  write("src/app.ts", APP);
  const entries = Object.keys(own.manifest.exports).filter((e) => !/\.(css|json)$/.test(e)).map((e) => own.name + e.slice(1));
  write("src/all.ts", `${entries.map((m, i) => `import * as m${i} from "${m}";`).join("\n")}\nexport const all = [${entries.map((_, i) => `m${i}`).join(", ")}];\n`);
  write("src/config.ts", `import type { ApplicationConfig } from "@angular/core";\nimport { provideClientHydration } from "@angular/platform-browser";\nexport const config: ApplicationConfig = { providers: [provideClientHydration()] };\n`);
  write("src/main.ts", `import { bootstrapApplication } from "@angular/platform-browser";\nimport { App } from "./app";\nimport { config } from "./config";\nvoid bootstrapApplication(App, config);\n`);
  write("src/main.server.ts", `import { mergeApplicationConfig } from "@angular/core";\nimport { bootstrapApplication, type BootstrapContext } from "@angular/platform-browser";\nimport { provideServerRendering, RenderMode, withRoutes } from "@angular/ssr";\nimport { App } from "./app";\nimport { config } from "./config";\nexport default (context: BootstrapContext) => bootstrapApplication(App, mergeApplicationConfig(config, { providers: [provideServerRendering(withRoutes([{ path: "**", renderMode: RenderMode.Prerender }]))] }), context);\n`);
  await run("npm install --no-audit --no-fund --loglevel=error", app);
  const has = JSON.parse(readFileSync(join(app, "node_modules/@parergon/angular/package.json"), "utf8"));
  say("installs by name, and wants real versions of the others", ["core", "markdown", "cards"].every((n) => has.dependencies[`@parergon/${n}`] === version));
  await run("npx ngc -p tsconfig.json --noEmit", app);
  say(`types of all ${entries.length} entries hold`, true);
  write("desk.mjs", `import { createDesk } from "@parergon/angular/ask/server";\nimport { openTable } from "@parergon/angular/ask/sql";\nimport { fromUIMessage } from "@parergon/angular/adapters";\nconsole.log(typeof createDesk({ messages: [], today: "2026-12-26" }).tool.execute, typeof openTable, typeof fromUIMessage);\n`);
  say("a plain server can make a desk, with only this package asked for", (await run("node desk.mjs", app)).trim() === "function function function");
  const built = await run("npx ng build", app);
  say("builds with strict templates and no library check skipped", !/WARNING|ERROR|▲/.test(built), /WARNING|ERROR|▲/.test(built) ? built : "");
  const page = readFileSync(join(app, "dist/app/browser/index.html"), "utf8");
  say("the server draws the answer, the cards and the grid", page.includes("$1,200") && page.includes("prg-receipt-lines") && page.includes("prg-dgrid") && !page.includes("$987,654"), ["$1,200", "prg-receipt-lines", "prg-dgrid", "$987,654"].map((t) => `${t}: ${page.includes(t)}`).join(", "));
  say("the server draws Markdown, not its marks", page.includes("<strong>Hello</strong>") && !page.includes("**Hello**"));
  say("a figure typed by a model is refused", page.includes("could not be shown"));

  const { chromium } = await import("node:module").then((m) => m.createRequire(join(root, "apps/landing/package.json"))("@playwright/test"));
  // Before the server: with no browser to open, nothing is left running to hide why.
  const browser = await chromium.launch({ ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}) });
  const files = spawn(process.execPath, ["-e", `const h=require("http"),f=require("fs"),p=require("path");h.createServer((q,r)=>{const u=new URL(q.url,"http://x").pathname;const x=p.join("dist/app/browser",u==="/"?"index.html":u);f.readFile(x,(e,b)=>e?r.writeHead(404).end():r.writeHead(200,{"content-type":{".html":"text/html",".js":"text/javascript",".css":"text/css"}[p.extname(x)]??"application/octet-stream"}).end(b))}).listen(${port},()=>console.log("up"))`], { cwd: app, stdio: ["ignore", "pipe", "inherit"] });
  try {
    await new Promise((r) => files.stdout.once("data", r));
    const tab = await browser.newPage();
    const errors = [];
    tab.on("pageerror", (e) => errors.push(e.message));
    tab.on("console", (m) => /error|warning/.test(m.type()) && !/favicon/.test(m.location().url) && errors.push(m.text()));
    // Every text the reader could have seen while the page came alive.
    await tab.addInitScript(() => {
      const seen = (window.seen = new Set());
      const look = () => (document.querySelector("prg-markdown") && seen.add(document.querySelector("prg-markdown").textContent), requestAnimationFrame(look));
      look();
    });
    await tab.goto(`http://localhost:${port}/`);
    await tab.waitForLoadState("networkidle");
    say("the browser takes it over without an error", errors.length === 0, errors.join(" | "));
    const seen = await tab.evaluate(() => [...window.seen]);
    say("the text never turns back into marks", seen.length === 1 && seen[0] === "Hello there", JSON.stringify(seen));
    say("each part is there once", (await tab.locator(".prg-receipt-lines").count()) === 1 && (await tab.locator(".prg-dgrid").count()) === 1);
    await tab.click("#more");
    await tab.waitForFunction(() => document.querySelector(".prg-kpi-value")?.textContent?.includes("1,500"));
    await tab.waitForFunction(() => document.querySelector(".prg-total, [data-prg-type=Total]")?.textContent?.includes("1,500"));
    say("new data reaches the figures and the cards", errors.length === 0, errors.join(" | "));
    if (process.env.SHOTS) await tab.screenshot({ path: join(process.env.SHOTS, `angular-${angular}.png`), fullPage: true });
  } finally {
    await browser.close();
    files.kill();
  }
}

/** The example as somebody copies it: nothing in it is changed, and it finds the packages by the version it asks for. */
async function example(registryUrl) {
  const app = join(work, "example");
  cpSync(join(root, "examples/angular/basic"), app, { recursive: true, filter: (f) => !/node_modules|[\\/](dist|\.angular)$/.test(f) });
  writeFileSync(join(app, ".npmrc"), `@parergon:registry=${registryUrl}\n`);
  await run("npm install --no-audit --no-fund --loglevel=error", app);
  await run("npm run build", app);
  console.log("  ok  The example can be copied out, installed and built");
}

let ours;
try {
  console.log("Packing");
  const packages = release(join(work, "npm"));
  ours = await registry(work, packages);
  const own = packages.find((p) => p.name === "@parergon/angular");
  const oldest = own.manifest.peerDependencies["@angular/core"].replace("^", "");
  const results = await Promise.allSettled([...(process.env.ONLY ? [process.env.ONLY] : [oldest, NEWEST]).map((v, i) => stranger(v, ours.url, own, 5211 + i)), example(ours.url)]);
  for (const r of results) if (r.status === "rejected") throw r.reason;
  console.log("\nThe Angular package installs and works outside the repository.");
} finally {
  ours?.stop();
  // Windows lets go of a stopped program's folder a moment later.
  if (!process.env.KEEP) rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  else console.log(work);
}
