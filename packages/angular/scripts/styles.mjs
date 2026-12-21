// The stylesheet is the one the React renderer ships: the markup is the same, so the look is too.
import { copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
copyFileSync(at("../../react/src/styles.css"), at("../dist/styles.css"));
