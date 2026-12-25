// The stylesheets are the ones the React renderer ships: the markup is the same, so the look is too.
import { copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
for (const name of ["styles", "grid", "viz", "gate", "runs", "experience", "extras", "packs", "agents", "ask"]) copyFileSync(at(`../../react/src/${name}.css`), at(`../dist/${name}.css`));
