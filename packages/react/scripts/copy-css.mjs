import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("dist", { recursive: true });
for (const file of ["styles.css", "extras.css", "packs.css", "agents.css"]) copyFileSync(`src/${file}`, `dist/${file}`);
