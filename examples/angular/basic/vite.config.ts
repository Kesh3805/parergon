import angular from "@analogjs/vite-plugin-angular";
import { defineConfig } from "vite";

// Vite looks for packages to prepare in every page it finds. Those in `look` are for a test, and need React.
export default defineConfig({ plugins: [angular({ tsconfig: "tsconfig.json" })], optimizeDeps: { entries: ["index.html"] } });
