import { defineConfig } from "vite";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  // The gallery is a page of its own: people and the tests open it, and the Studio does not load it.
  build: { rollupOptions: { input: ["index.html", "gallery.html"] } },
  server: { port: 5178, strictPort: true },
  preview: { port: 5179, strictPort: true },
});
