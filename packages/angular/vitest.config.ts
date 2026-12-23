import { resolve } from "node:path";
import angular from "@analogjs/vite-plugin-angular";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [angular({ tsconfig: resolve(import.meta.dirname, "tsconfig.vitest.json") })],
  // The entries beside the main one import it by name, as they do once built.
  resolve: { alias: [{ find: /^@parergon\/angular$/, replacement: resolve(import.meta.dirname, "src/public-api.ts") }, { find: /^@parergon\/angular\/(.*)$/, replacement: `${import.meta.dirname.replaceAll("\\", "/")}/$1/index.ts` }] },
  // The first test in a file compiles every template, which takes seconds on a busy machine.
  test: { testTimeout: 20_000, globals: true, environment: "jsdom", setupFiles: ["test/setup.ts"], include: ["test/**/*.test.ts"] },
});
