import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, test } from "@playwright/test";
import { EXAMPLES } from "../src/examples.js";
import { exportScenario } from "../src/exporters.js";
import { scenarioOf } from "../src/trace.js";

/** Exported code is for pasting into a real project, so it must compile under strict settings. */
test("every exported React file and test typechecks", () => {
  const dir = join(import.meta.dirname, "..", ".export-check");
  mkdirSync(dir, { recursive: true });
  for (const e of EXAMPLES) {
    const scenario = scenarioOf(e, e.payload);
    for (const [name, actions, brand] of [["plain", [], undefined], ["full", ["change_plan"], "harbor"]] as const) {
      for (const kind of ["react", "replay"] as const) writeFileSync(join(dir, `${e.id}-${name}-${kind}.tsx`), exportScenario(kind, scenario, [], actions, brand));
    }
  }
  writeFileSync(join(dir, "env.d.ts"), 'declare module "*.css";\n');
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noEmit: true, skipLibCheck: true, jsx: "react-jsx", module: "ESNext", moduleResolution: "Bundler", target: "ES2022", lib: ["ES2023", "DOM"], types: [] }, include: ["*"] }));
  const tsc = join(dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "bin", "tsc");
  let output = "";
  try {
    execFileSync(process.execPath, [tsc, "-p", dir], { encoding: "utf8" });
  } catch (error) {
    output = String((error as { stdout?: string }).stdout ?? error);
  }
  expect(output).toBe("");
});
