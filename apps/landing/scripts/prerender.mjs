/** Writes the page as plain HTML, so it reads before any script runs and without one. */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const file = resolve(process.argv[2] ?? "dist", "index.html");
const { render } = await import(pathToFileURL(resolve(".server/render.js")).href);
const html = readFileSync(file, "utf8");
if (!html.includes('<div id="root"></div>')) throw new Error("The page has no empty root to fill");
writeFileSync(file, html.replace('<div id="root"></div>', () => `<div id="root">${render()}</div>`));
process.exit(0);
