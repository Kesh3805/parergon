import { createRequire } from "node:module";
import { dirname } from "node:path";
import { defineConfig } from "vitest/config";

// Every import of React, the SDK's included, resolves to this package's React 18. Two copies of
// React would make hooks throw, so a passing run also shows the SDK used this one.
const require = createRequire(import.meta.url);
const pkg = (name: string) => dirname(require.resolve(`${name}/package.json`));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^react$/, replacement: pkg("react") },
      { find: /^react\/(.*)$/, replacement: `${pkg("react")}/$1` },
      { find: /^react-dom$/, replacement: pkg("react-dom") },
      { find: /^react-dom\/(.*)$/, replacement: `${pkg("react-dom")}/$1` },
    ],
    dedupe: ["react", "react-dom"],
  },
  test: {
    environment: "jsdom",
    server: { deps: { inline: [/@parergon\//, /@testing-library\//] } },
  },
});
