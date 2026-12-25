import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("dist", { recursive: true });
for (const file of ["styles.css", "extras.css", "packs.css", "agents.css", "runs.css", "gate.css", "viz.css", "grid.css", "experience.css", "ask.css"]) copyFileSync(`src/${file}`, `dist/${file}`);
