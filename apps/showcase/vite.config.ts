import { defineConfig } from "vite";

export default defineConfig({
  // The recorded chat, and the page that answers questions about data.
  build: { rolldownOptions: { input: ["index.html", "ask/index.html"] } },
  oxc: { jsx: { runtime: "automatic" } },
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
});
