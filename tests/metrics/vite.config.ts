import { defineConfig } from "vite";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { dedupe: ["react", "react-dom", "@parergon/core", "@parergon/react"] },
  server: { port: 5182, strictPort: true },
  preview: { port: 5183, strictPort: true },
});
