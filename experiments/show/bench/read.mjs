/** `node bench/read.mjs <file...>`: the calls of a run and what came back. */
import { readFileSync } from "node:fs";
for (const f of process.argv.slice(2)) {
  console.log(`\n== ${f.split(/[\\/]/).at(-1)}`);
  for (const m of readFileSync(f, "utf8").split("\n").filter(Boolean).map(JSON.parse)) for (const c of m.message?.content ?? []) {
    if (c.type === "tool_use") console.log(">", c.name.replace("mcp__company__", ""), JSON.stringify(c.input).slice(0, 420));
    if (c.type === "tool_result") console.log(c.is_error ? "  REFUSED" : "  ok", (typeof c.content === "string" ? c.content : c.content.map((x) => x.text).join(" ")).slice(0, c.is_error ? 600 : 110));
    if (c.type === "text") console.log("  SAYS", c.text.replace(/\s+/g, " ").slice(0, 300));
  }
}
