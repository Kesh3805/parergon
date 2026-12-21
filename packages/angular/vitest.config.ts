import { resolve } from "node:path";
import angular from "@analogjs/vite-plugin-angular";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [angular({ tsconfig: resolve(import.meta.dirname, "tsconfig.vitest.json") })],
  test: { globals: true, environment: "jsdom", setupFiles: ["test/setup.ts"], include: ["test/**/*.test.ts"] },
});
