import { resolve } from "node:path";
import { defineConfig } from "vite";

const here = import.meta.dirname;
const before = resolve(here, ".before/d436db8/packages");
const src = (pkg: string, file: string) => resolve(before, pkg, "src", file);

export default defineConfig({
  base: "./",
  server: { port: 5194, strictPort: true },
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: [
      { find: /^before\/react$/, replacement: src("react", "index.ts") },
      { find: /^before\/describe$/, replacement: src("react", "describe.ts") },
      { find: /^before\/styles\.css$/, replacement: src("react", "styles.css") },
    ],
  },
  plugins: [
    {
      // The old packages import each other by name, and must not be given the new ones.
      name: "before",
      enforce: "pre",
      resolveId(id, from) {
        if (!from?.includes(".before")) return;
        // Packages it needs that are no longer installed.
        if (id === "rehype-katex" || id === "remark-math") return resolve(here, "scripts/gone", `${id}.ts`);
        if (!id.startsWith("@parergon/")) return;
        const [, pkg, entry] = id.split("/");
        return src(pkg!, entry ? `${entry}/index.ts` : "index.ts");
      },
    },
  ],
  build: { rolldownOptions: { input: ["index.html", "before.html", "after.html"].map((f) => resolve(here, f)) } },
});
