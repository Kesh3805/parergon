import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  oxc: { jsx: { runtime: "automatic" } },
  ssr: { noExternal: true },
  // The packages mark their client components; a bundle has no use for the mark.
  build: { rolldownOptions: { onwarn: (warning, show) => void (["MODULE_LEVEL_DIRECTIVE", "INEFFECTIVE_DYNAMIC_IMPORT"].includes(warning.code ?? "") || show(warning)) } },
  server: { port: 5186, strictPort: true },
  preview: { port: 5187, strictPort: true },
});
