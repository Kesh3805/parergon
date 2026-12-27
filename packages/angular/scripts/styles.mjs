// The stylesheets are the ones the React renderer ships: the markup is the same, so the look is too.
import { copyFileSync, cpSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
for (const name of ["styles", "grid", "viz", "gate", "runs", "experience", "extras", "packs", "agents", "ask", "tool-answer"]) copyFileSync(at(`../../react/src/${name}.css`), at(`../dist/${name}.css`));
// So that `skills sync` finds the one that goes with the installed version.
cpSync(at("../../../skills"), at("../dist/skills"), { recursive: true });
