import { copyFileSync, cpSync, mkdirSync } from "node:fs";
mkdirSync("dist", { recursive: true });
for (const file of ["styles.css", "extras.css", "packs.css", "agents.css", "runs.css", "gate.css", "viz.css", "grid.css", "experience.css", "ask.css", "tool-answer.css"]) copyFileSync(`src/${file}`, `dist/${file}`);
// So that `skills sync` finds the one that goes with the installed version.
cpSync("../../skills", "dist/skills", { recursive: true });
