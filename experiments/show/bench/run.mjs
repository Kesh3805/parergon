/** Runs the test: `node bench/run.mjs <folder> <model> <round...>`. A run that is there already is not made again. */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tasks } from "./tasks.mjs";
const [folder, model, ...rounds] = process.argv.slice(2);
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const out = resolve(folder);
mkdirSync(out, { recursive: true });
const node = process.execPath;
const config = { A: { command: node, args: [at("./server.mjs")] }, B: { command: node, args: [at("./server.mjs")], env: { ARM: "B" } }, C: { command: node, args: [at("../front.mjs"), "--always", node, at("./server.mjs")] } };
for (const [arm, server] of Object.entries(config)) writeFileSync(`${out}/${arm}.json`, JSON.stringify({ mcpServers: { company: server } }));
const some = process.env.TASKS?.split(",");
const jobs = rounds.flatMap((round) => tasks.filter((t) => !some || some.includes(t.id)).flatMap((task) => Object.keys(config).map((arm) => ({ round, task, arm, file: `${out}/${arm}-${task.id}-${round}.jsonl` })))).filter((j) => !existsSync(j.file));
// In no order that favours one of them.
for (let i = jobs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [jobs[i], jobs[j]] = [jobs[j], jobs[i]]; }
const system = "You are the assistant in a company's chat app. Today is 2026-12-31. Answer with the tools you have.";
const one = ({ task, arm, file }) => new Promise((done) => {
  const child = spawn("claude", ["-p", "--model", model, "--tools", "", "--strict-mcp-config", "--mcp-config", `${out}/${arm}.json`, "--allowedTools", "mcp__company", "--setting-sources", "", "--no-session-persistence", "--system-prompt", system, "--output-format", "stream-json", "--verbose"], { cwd: out, stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, ENABLE_TOOL_SEARCH: "false" } });
  let [text, bad] = ["", ""];
  child.stdout.on("data", (d) => (text += d));
  child.stderr.on("data", (d) => (bad += d));
  const timer = setTimeout(() => child.kill(), 180_000);
  child.on("close", () => { clearTimeout(timer); const ok = /"type":"result"/.test(text) && !/"is_error":true,"duration/.test(text) && !/"subtype":"success","is_error":true/.test(text); if (ok) writeFileSync(file, text); else console.log("FAILED", arm, task.id, (bad || text.slice(-300)).slice(0, 300)); done(ok); });
  child.stdin.end(task.ask);
});
const t = Date.now();
let [made, failed] = [0, 0];
await Promise.all(Array.from({ length: 6 }, async () => { for (let job; failed < 4 && (job = jobs.pop()); ) (await one(job)) ? made++ : failed++; }));
console.log(`${made} runs in ${Math.round((Date.now() - t) / 1000)} s, ${failed} failed`);
