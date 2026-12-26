import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Compile the ts and tsx samples in the root README so the first code a
// visitor copies cannot drift from the packages. Each sample is written
// into a temporary folder inside the package it imports from, so module
// resolution sees that package's dependencies, and checked with that
// package's own TypeScript. Run after `pnpm build`, as `pnpm verify` does,
// because the packages import @parergon/core through its built types.

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readme = readFileSync(join(root, "README.md"), "utf8");

const samples = [...readme.matchAll(/```(tsx?)\n([\s\S]*?)```/g)].map(
  (match, index) => ({
    index: index + 1,
    language: match[1],
    code: match[2],
  }),
);

if (samples.length === 0) {
  console.error("readme-samples: no ts or tsx samples found in README.md");
  process.exit(1);
}

const hosts = {
  angular: {
    dir: join(root, "packages", "angular"),
    paths: { "@parergon/angular": ["../src/public-api.ts"] },
  },
  react: {
    dir: join(root, "packages", "react"),
    paths: { "@parergon/react": ["../src/index.ts"] },
  },
};

function hostFor(code) {
  if (code.includes("@parergon/angular")) return hosts.angular;
  return hosts.react;
}

let failed = false;

for (const sample of samples) {
  const host = hostFor(sample.code);
  const dir = mkdtempSync(join(host.dir, ".readme-samples-"));
  try {
    writeFileSync(join(dir, `sample.${sample.language}`), sample.code);
    writeFileSync(
      join(dir, "declarations.d.ts"),
      'declare module "*.css";\n',
    );
    writeFileSync(
      join(dir, "tsconfig.json"),
      JSON.stringify(
        {
          compilerOptions: {
            target: "ES2022",
            lib: ["ES2022", "DOM", "DOM.Iterable"],
            module: "ESNext",
            moduleResolution: "bundler",
            jsx: "react-jsx",
            strict: true,
            noEmit: true,
            skipLibCheck: true,
            esModuleInterop: true,
            forceConsistentCasingInFileNames: true,
            experimentalDecorators: true,
            useDefineForClassFields: false,
            paths: host.paths,
          },
          include: [`sample.${sample.language}`, "declarations.d.ts"],
        },
        null,
        2,
      ),
    );
    const tsc = join(host.dir, "node_modules", ".bin", "tsc");
    const result = spawnSync(tsc, ["-p", join(dir, "tsconfig.json")], {
      cwd: host.dir,
      stdio: "inherit",
    });
    if (result.error) {
      console.error(
        `readme-samples: could not run tsc for sample ${sample.index}: ${result.error.message}`,
      );
      failed = true;
    } else if (result.status !== 0) {
      console.error(
        `readme-samples: README sample ${sample.index} (${sample.language}) does not compile`,
      );
      failed = true;
    } else {
      console.log(
        `readme-samples: sample ${sample.index} (${sample.language}) compiles`,
      );
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (failed) process.exit(1);
console.log(`readme-samples: ${samples.length} README samples compile`);
