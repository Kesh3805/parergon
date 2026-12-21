/**
 * Installs the packages as a stranger would: packed, with npm, in a new folder outside this repository.
 *
 *   node scripts/consumer.mjs        after `pnpm build`
 *
 * For React 18 and 19: every export is type-checked under both module resolutions with no library check skipped,
 * loaded by plain Node, and drawn on the server. Then a small app is built, to see that its styles come along and
 * that what it does not import stays out. Last, the AI SDK example runs from the packed copies against a stand-in
 * for the model, through the real transport.
 */
import { execSync, spawn } from "node:child_process";
import { createServer } from "node:http";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const root = resolve(import.meta.dirname, "..");
const work = mkdtempSync(join(tmpdir(), "parergon-consumer-"));
const run = (command, cwd) => {
  try {
    return execSync(command, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_PATH: "" } });
  } catch (e) {
    throw new Error(`${command}\n${e.stdout}\n${e.stderr}`);
  }
};
const check = (what, ok, detail = "") => {
  if (!ok) throw new Error(`${what}: no. ${detail}`);
  console.log(`  ok  ${what}${detail ? ` (${detail})` : ""}`);
};
const manifest = (name) => JSON.parse(readFileSync(join(root, "packages", name, "package.json"), "utf8"));
const dev = { typescript: "7.0.2", vite: "8.4.2", "@types/node": "^24.19.5" };
let server;

try {
  console.log("Packing");
  for (const name of ["core", "markdown", "react"]) run(`pnpm pack --pack-destination "${work}"`, join(root, "packages", name));
  const tars = readdirSync(work).filter((f) => f.endsWith(".tgz"));
  const tar = (name) => `file:${join(work, tars.find((f) => f.startsWith(`parergon-${name}-`))).replace(/\\/g, "/")}`;
  const own = { "@parergon/core": tar("core"), "@parergon/markdown": tar("markdown"), "@parergon/react": tar("react") };

  const entries = ["core", "react"].flatMap((name) => Object.keys(manifest(name).exports).map((path) => `@parergon/${name}${path.slice(1)}`)).filter((p) => !p.endsWith("package.json"));
  const modules = entries.filter((p) => !p.endsWith(".css"));

  for (const [react, types] of [["18.3.1", ["18.3.33", "18.3.7"]], ["19.3.1", ["19.3.3", "19.3.0"]]]) {
    console.log(`React ${react}`);
    const app = join(work, `react-${react}`);
    mkdirSync(join(app, "src"), { recursive: true });
    const write = (path, text) => writeFileSync(join(app, path), text);
    // React's own package needs @parergon/core and @parergon/markdown by version, and they are on no registry yet.
    write("package.json", JSON.stringify({ name: "a-stranger", private: true, type: "module", dependencies: { ...own, react, "react-dom": react }, devDependencies: { ...dev, "@types/react": types[0], "@types/react-dom": types[1] }, overrides: { "@parergon/core": own["@parergon/core"], "@parergon/markdown": own["@parergon/markdown"] } }, null, 2));
    run("npm install --no-audit --no-fund --loglevel=error", app);
    const installed = JSON.parse(readFileSync(join(app, "node_modules/@parergon/react/package.json"), "utf8"));
    check("installs with npm, and asks for a real version of core", installed.dependencies["@parergon/core"] === manifest("core").version, installed.dependencies["@parergon/core"]);

    write("src/all.ts", `${modules.map((m, i) => `import * as m${i} from "${m}";`).join("\n")}\nexport const all = [${modules.map((_, i) => `m${i}`).join(", ")}];\n`);
    write("src/main.tsx", `import { ParergonMessage, ParergonProvider } from "@parergon/react";
import "@parergon/react/styles.css";
import { createRoot } from "react-dom/client";
createRoot(document.getElementById("root")!).render(<ParergonProvider><ParergonMessage message="**Hello**" data={{ total: 1200 }} /></ParergonProvider>);
`);
    write("src/css.d.ts", `declare module "*.css";\n`);
    for (const [module, moduleResolution] of [["ESNext", "Bundler"], ["NodeNext", "NodeNext"]]) {
      write("tsconfig.json", JSON.stringify({ compilerOptions: { target: "ES2022", lib: ["ES2022", "DOM", "DOM.Iterable"], module, moduleResolution, jsx: "react-jsx", strict: true, noEmit: true, skipLibCheck: false, types: [] }, include: ["src"] }));
      run("npx tsc", app);
      check(`types of all ${modules.length} entries hold, ${moduleResolution}`, true);
    }

    write("draw.mjs", `${modules.map((m) => `await import("${m}");`).join("\n")}
import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { createElement as h, version } from "react";
import { renderToString } from "react-dom/server";
const surface = (value) => ({ id: "s", revision: 0, rootId: "k", nodes: { k: { id: "k", type: "Kpi", props: { label: "Orders", unit: "USD", value } } } });
const draw = (value) => renderToString(h(ParergonProvider, null, h(ParergonMessage, { message: { id: "m", status: "complete", data: { orders: [{ total: 700 }, { total: 500 }] }, parts: [{ type: "surface", id: "s", surface: surface(value) }] } })));
console.log(JSON.stringify({ version, bound: draw({ path: "/orders", pipe: [{ sum: "total" }] }), typed: draw(987654) }));
`);
    const drawn = JSON.parse(run("node draw.mjs", app));
    check("every entry loads in plain Node, and a figure comes from the app's data", drawn.version === react && drawn.bound.includes("$1,200"));
    check("a figure typed by a model is refused", !/987,?654/.test(drawn.typed) && drawn.typed.includes("could not be shown"));

    write("index.html", `<!doctype html><div id="root"></div><script type="module" src="/src/main.tsx"></script>`);
    run("npx vite build", app);
    const files = readdirSync(join(app, "dist/assets"));
    const read = (f) => readFileSync(join(app, "dist/assets", f), "utf8");
    const html = readFileSync(join(app, "dist/index.html"), "utf8");
    const first = files.filter((f) => f.endsWith(".js") && html.includes(f));
    check("the styles come along", files.some((f) => f.endsWith(".css") && read(f).includes(".prg-kpi")));
    const text = first.map(read).join("");
    check("what is not imported stays out", !/prg-boxplot|prg-receipt|prg-retention|Answer with one JSON object/.test(files.filter((f) => f.endsWith(".js")).map(read).join("")));
    check("the first load", true, `${(gzipSync(text).length / 1000).toFixed(1)} KB compressed, React included`);
  }

  console.log("The AI SDK example");
  const example = join(work, "ai-sdk");
  cpSync(join(root, "examples/ai-sdk"), example, { recursive: true, filter: (f) => !/node_modules|[\\/]dist$/.test(f) });
  const pkg = JSON.parse(readFileSync(join(example, "package.json"), "utf8"));
  writeFileSync(join(example, "package.json"), JSON.stringify({ ...pkg, dependencies: { ...pkg.dependencies, ...own }, overrides: { "@parergon/core": own["@parergon/core"], "@parergon/markdown": own["@parergon/markdown"] } }, null, 2));
  run("npm install --no-audit --no-fund --loglevel=error", example);
  run("npx tsc", example);
  run("npx vite build", example);
  check("types hold and it builds", true);

  const replies = [
    { text: "Orders.", show: { type: "Kpi", props: { label: "Revenue", value: 5 } } },
    { text: "What came in.", show: { type: "Kpi", props: { label: "Recorded revenue", unit: "USD", value: { path: "/data/shop/months", pipe: [{ sum: "revenue" }] } } } },
  ];
  const seen = [];
  const model = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    seen.push(body);
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(replies[seen.length - 1] ?? {}) }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } }));
  });
  await new Promise((r) => model.listen(0, "127.0.0.1", r));
  const port = 5197;
  server = spawn(process.execPath, ["server.ts"], { cwd: example, env: { ...process.env, PORT: String(port), GEMINI_API_KEY: "not-a-key", GEMINI_URL: `http://127.0.0.1:${model.address().port}` }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((r, no) => (server.stdout.once("data", r), server.once("exit", () => no(new Error("The example's server stopped")))));
  const response = await fetch(`http://127.0.0.1:${port}/api/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "c", messages: [{ id: "u", role: "user", parts: [{ type: "text", text: "What came in?" }] }] }) });
  const chunks = (await response.text()).split("\n").filter((l) => l.startsWith("data: {")).map((l) => JSON.parse(l.slice(6)));
  model.close();
  const part = (type) => chunks.find((c) => c.type === type);
  check("a plan with a typed figure is sent back, and the second one goes out", seen.length === 2 && seen[1].includes("That answer cannot be shown") && part("data-plan")?.data.nodes.show.props.label === "Recorded revenue");
  check("the figures come from the app, and the model was sent none", part("data-shop")?.data.months[0].revenue === 42100 && !/42100|45800|43950/.test(seen.join("")));
  console.log("\nBoth packages install and work outside the repository.");
} finally {
  server?.kill();
  // Windows lets go of a stopped program's folder a moment later.
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
