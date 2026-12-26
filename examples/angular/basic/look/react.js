import { createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { defaultCatalog, ParergonMessage, ParergonProvider } from "../../../../packages/react/dist/index.js";
import { agentCatalog } from "../../../../packages/react/dist/agents/index.js";
import { extraCatalog } from "../../../../packages/react/dist/extras.js";
import { businessCatalog, designCatalog } from "../../../../packages/react/dist/packs/index.js";
import "./styles.js";
import { actions, samples, url } from "./samples.js";

const theme = new URLSearchParams(location.search).get("theme") === "dark" ? "dark" : "light";
createRoot(document.querySelector("look-root")).render(
  h(ParergonProvider, { theme, motion: "none", actions, url, registry: { ...defaultCatalog, ...extraCatalog, ...businessCatalog, ...designCatalog, ...agentCatalog } },
    samples.map((s) => h("section", { key: s.name, "data-name": s.name }, h(ParergonMessage, { message: s.message, data: s.data, mode: "planned" })))),
);
