import { resolve } from "node:path";
import angular from "@analogjs/vite-plugin-angular";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [angular({ tsconfig: resolve(import.meta.dirname, "tsconfig.vitest.json") })],
  // The first test in a file compiles every template, which takes seconds on a busy machine.
  test: { testTimeout: 20_000, globals: true, environment: "jsdom", setupFiles: ["test/setup.ts"], include: ["test/**/*.test.ts"] },
});
