import { defineConfig } from "vite";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  // The gallery is a page of its own: people and the tests open it, and the Studio does not load it.
  build: { rollupOptions: { input: ["index.html", "gallery.html"] } },
  // Live answers while developing: run `pnpm -C apps/worker dev` beside it. Without it the Studio is offline.
  server: { port: 5178, strictPort: true, proxy: { "/api": { target: "http://localhost:8787", changeOrigin: true, headers: { origin: "http://localhost:8787" } } } },
  preview: { port: 5179, strictPort: true, proxy: {} },
});
