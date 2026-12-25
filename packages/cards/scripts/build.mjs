/**
 * Bundles the cards of @parergon/react for renderers that have no React. The source is the same file for file;
 * three modules are swapped: React for Preact, and the provider and the built-in catalog for what a card asks of them.
 */
import { cpSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const here = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const react = resolve(here, "../react/src");
const swap = new Map([
  [resolve(react, "provider"), resolve(here, "src/shim/provider.tsx")],
  [resolve(react, "catalog/index"), resolve(here, "src/shim/catalog.ts")],
]);
const PREACT = { react: "preact/compat", "react/jsx-runtime": "preact/jsx-runtime", "react-dom": "preact/compat", "react-dom/client": "preact/compat/client" };

rmSync(resolve(here, "dist"), { recursive: true, force: true });
await build({
  configFile: false,
  root: here,
  // "use client" is React's, and means nothing here.
  logLevel: "error",
  plugins: [
    {
      name: "cards",
      enforce: "pre",
      async resolveId(id, from) {
        if (Object.hasOwn(PREACT, id)) return this.resolve(PREACT[id], resolve(here, "src/index.ts"), { skipSelf: true });
        const at = id.startsWith("@react/") ? resolve(react, id.slice(7)) : id.startsWith(".") && from?.replace(/\\/g, "/").includes("/packages/react/src/") ? resolve(dirname(from), id) : undefined;
        if (!at) return null;
        const swapped = swap.get(at.replace(/\.js$/, ""));
        return swapped ?? this.resolve(at.replace(/\.js$/, ""), undefined, { skipSelf: true });
      },
    },
  ],
  resolve: { extensions: [".tsx", ".ts", ".mjs", ".js"] },
  build: {
    outDir: "dist",
    minify: false,
    target: "es2022",
    lib: { entry: { index: "src/index.ts", extras: "src/extras.ts", packs: "src/packs.ts", agents: "src/agents.ts" }, formats: ["es"] },
    rollupOptions: { external: [/^@parergon\/core/], output: { entryFileNames: "[name].js", chunkFileNames: "parts/[name].js" } },
  },
});
cpSync(resolve(here, "src/types"), resolve(here, "dist"), { recursive: true });
