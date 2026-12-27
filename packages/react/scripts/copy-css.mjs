import { copyFileSync, cpSync, mkdirSync, writeFileSync } from "node:fs";
import { toolStyles } from "./tool-css.mjs";
mkdirSync("dist", { recursive: true });
for (const file of ["styles.css", "extras.css", "packs.css", "agents.css", "runs.css", "gate.css", "viz.css", "grid.css", "experience.css", "ask.css"]) copyFileSync(`src/${file}`, `dist/${file}`);
writeFileSync("dist/tool-answer.css", toolStyles("src"));
// So that `skills sync` finds the one that goes with the installed version.
cpSync("../../skills", "dist/skills", { recursive: true });
