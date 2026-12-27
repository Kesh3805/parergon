// The stylesheets are the ones the React renderer ships: the markup is the same, so the look is too.
import { copyFileSync, cpSync, writeFileSync } from "node:fs";
import { toolStyles } from "../../react/scripts/tool-css.mjs";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
for (const name of ["styles", "grid", "viz", "gate", "runs", "experience", "extras", "packs", "agents", "ask"]) copyFileSync(at(`../../react/src/${name}.css`), at(`../dist/${name}.css`));
writeFileSync(at("../dist/tool-answer.css"), toolStyles(at("../../react/src")));
// So that `skills sync` finds the one that goes with the installed version.
cpSync(at("../../../skills"), at("../dist/skills"), { recursive: true });
