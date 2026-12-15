import { defineConfig } from "vite";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
});
