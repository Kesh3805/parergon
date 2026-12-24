import { defineConfig } from "vitest/config";

// Not vite.config.ts: that one gives the examples the site's own theme, and a recipe is tested as an app would run it.
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  test: { include: ["test/**/*.test.{ts,tsx}"] },
});
