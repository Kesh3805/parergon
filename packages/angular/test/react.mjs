/** React's own drawing of a surface, from its build (`pnpm build` makes it), for Angular's to be held to. */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const react = resolve(dirname(fileURLToPath(import.meta.url)), "../../react");
const from = createRequire(resolve(react, "package.json"));
const load = (path) => import(/* @vite-ignore */ pathToFileURL(path).href);

async function mount(element) {
  const { createElement: h } = await load(from.resolve("react"));
  const { createRoot } = await load(from.resolve("react-dom/client"));
  const { flushSync } = await load(from.resolve("react-dom"));
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const render = async (...rest) => {
    const drawn = await element(h, ...rest);
    flushSync(() => root.render(drawn));
  };
  await render();
  return { host, render, unmount: () => root.unmount() };
}

/** `props` are the message's, `provider` its provider's. Motion is off unless the provider says otherwise. */
export async function drawnByReact(props, provider = {}) {
  const { ParergonMessage, ParergonProvider } = await load(resolve(react, "dist/index.js"));
  return mount((h) => h(ParergonProvider, { motion: "none", ...provider }, h(ParergonMessage, props)));
}

/** One exported component of an entry beside the main one, such as `grid/index.js` and `ParergonGrid`; `within` wraps it. */
export async function partByReact(entry, name, props, provider = {}, within = (h, inner) => inner) {
  const { ParergonProvider } = await load(resolve(react, "dist/index.js"));
  const parts = await load(resolve(react, "dist", entry));
  return mount((h, next = props) => h(ParergonProvider, { motion: "none", ...provider }, within(h, h(parts[name], next), parts)));
}

/** A file of this repository's packages, as text. */
export const sourceOf = async (path) => (await readFile(resolve(react, "..", path), "utf8")).replace(/\r\n/g, "\n");

/** Every card beside the built-in catalog, as React has them. */
export async function reactCards() {
  const [{ defaultCatalog }, { extraCatalog }, { businessCatalog, designCatalog }, { agentCatalog }] = await Promise.all(["catalog/index.js", "extras.js", "packs/index.js", "agents/index.js"].map((p) => load(resolve(react, "dist", p))));
  return { ...defaultCatalog, ...extraCatalog, ...businessCatalog, ...designCatalog, ...agentCatalog };
}
