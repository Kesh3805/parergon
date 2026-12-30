import { createElement as h, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { KeepPlace } from "../../../../packages/react/dist/grid/index.js";

const off = new URLSearchParams(location.search).has("off");
const start = Array.from({ length: 30 }, (_, i) => ({ id: i, height: 160 }));
const Block = ({ id, height }) => h("section", { id: `b${id}`, style: { height } }, h("p", null, `Block ${id} `, h("input", { "aria-label": `Field ${id}` })));
function Page() {
  const [{ blocks, turn }, set] = useState({ blocks: start, turn: 0 });
  window.change = (blocks, turn) => flushSync(() => set({ blocks, turn }));
  const all = blocks.map((b) => h(Block, { key: b.id, ...b }));
  return off ? all : h(KeepPlace, { follow: turn }, all);
}
createRoot(document.querySelector("keep-root")).render(h(Page));
