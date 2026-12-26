import angular from "@analogjs/vite-plugin-angular";
import { defineConfig } from "vite";

// The chat itself runs in ../../react/ask: pnpm --filter parergon-example-ask dev
export default defineConfig({ plugins: [angular({ tsconfig: "tsconfig.json" })], server: { proxy: { "/api": "http://localhost:5191" } } });
