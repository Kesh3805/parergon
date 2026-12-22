/** React's own drawing of a surface, from its build (`pnpm build` makes it), for Angular's to be held to. */
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const react = resolve(dirname(fileURLToPath(import.meta.url)), "../../react");
const from = createRequire(resolve(react, "package.json"));
const load = (path) => import(/* @vite-ignore */ pathToFileURL(path).href);

export async function drawnByReact(message, data, actions) {
  const { createElement: h } = await load(from.resolve("react"));
  const { createRoot } = await load(from.resolve("react-dom/client"));
  const { flushSync } = await load(from.resolve("react-dom"));
  const { ParergonMessage, ParergonProvider } = await load(resolve(react, "dist/index.js"));
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  flushSync(() => root.render(h(ParergonProvider, { actions, motion: "none" }, h(ParergonMessage, { message, data, mode: "planned" }))));
  return { host, unmount: () => root.unmount() };
}
