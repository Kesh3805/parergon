import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/"); // As the bundler writes them: otherwise one file is two modules.

/** Examples import "@parergon/react" like any app; on this site they also get its theme and brand. */
const hosted: Plugin = {
  name: "docs-hosted-examples",
  enforce: "pre",
  resolveId: (id, importer) => (id === "@parergon/react" && importer && /[\\/]src[\\/]examples[\\/]/.test(importer) ? here("src/host.tsx") : undefined),
};

/** In development each page is rendered on request; the build writes them all (scripts/prerender.mjs). */
const pages: Plugin = {
  name: "docs-pages",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const path = (req.url ?? "/").split("?")[0]!;
      if (req.headers.accept?.includes("text/html") !== true && path !== "/search.json") return next();
      try {
        const { readFile } = await import("node:fs/promises");
        const site = (await server.ssrLoadModule("/src/render.tsx")) as typeof import("./src/render");
        if (path === "/search.json") return void res.setHeader("content-type", "application/json").end(JSON.stringify(site.searchIndex()));
        const page = site.renderPage(path.replace(/^\/|\/$/g, ""), await readFile(here("index.html"), "utf8"));
        res.statusCode = page.found ? 200 : 404;
        res.setHeader("content-type", "text/html").end(await server.transformIndexHtml(path, page.html));
      } catch (error) {
        next(error);
      }
    });
  },
};

export default defineConfig({
  base: "./",
  oxc: { jsx: { runtime: "automatic" } },
  plugins: [hosted, pages],
  ssr: { noExternal: true },
  // The packages mark their client components; a bundle has no use for the mark.
  build: { rolldownOptions: { onwarn: (warning, show) => void (["MODULE_LEVEL_DIRECTIVE", "INEFFECTIVE_DYNAMIC_IMPORT"].includes(warning.code ?? "") || show(warning)) } },
  server: { port: 5182, strictPort: true },
  preview: { port: 5183, strictPort: true },
});
