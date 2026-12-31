import { reviewPage } from "@parergon/review/page";
import { defineConfig, type Plugin } from "vite";

/** The list of Review as its server hands it to a chat app: a whole page, in one file. */
const review = (): Plugin => ({
  name: "review-page",
  resolveId: (id) => (id === "virtual:review-page" ? `\0${id}` : undefined),
  load: async (id) => (id === "\0virtual:review-page" ? `export default ${JSON.stringify(await reviewPage())}` : undefined),
});

export default defineConfig({
  plugins: [review()],
  // The recorded chat, the page that answers questions about data, and the one to try Review on.
  build: { rolldownOptions: { input: ["index.html", "ask/index.html", "review/index.html"] } },
  oxc: { jsx: { runtime: "automatic" } },
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
});
