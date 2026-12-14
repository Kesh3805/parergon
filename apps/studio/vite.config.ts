import { defineConfig } from "vite";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  server: { port: 5178, strictPort: true },
  preview: { port: 5179, strictPort: true },
});
