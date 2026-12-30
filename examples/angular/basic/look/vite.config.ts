import { resolve } from "node:path";
import angular from "@analogjs/vite-plugin-angular";
import { defineConfig } from "vite";

const at = (p: string) => resolve(import.meta.dirname, p);
export default defineConfig({
  root: import.meta.dirname,
  base: "./",
  plugins: [angular({ tsconfig: at("tsconfig.json") })],
  resolve: {
    alias: [
      { find: /^(react|react-dom)($|\/)/, replacement: `${at("../../../../packages/react/node_modules").replaceAll("\\", "/")}/$1$2` },
      { find: /^@parergon\/react\/(agents|packs)\/examples$/, replacement: `${at("../../../../packages/react/dist").replaceAll("\\", "/")}/$1/examples.js` },
    ],
  },
  build: { outDir: at("dist"), emptyOutDir: true, chunkSizeWarningLimit: 5000, rollupOptions: { input: ["angular", "react", "keep-angular", "keep-react", "places-angular", "places-react"].map((n) => at(`${n}.html`)) } },
});
