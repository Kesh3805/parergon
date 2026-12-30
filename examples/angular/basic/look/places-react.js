import { createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { ParergonMessage, ParergonProvider } from "../../../../packages/react/dist/index.js";
import "./styles.js";

const root = createRoot(document.querySelector("look-root"));
const theme = new URLSearchParams(location.search).get("theme") ?? "light";
window.show = (message) => root.render(h(ParergonProvider, { theme, motion: "none" }, h(ParergonMessage, { message })));
