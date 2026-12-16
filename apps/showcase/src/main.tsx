import "@fontsource-variable/familjen-grotesk";
import "@parergon/react/styles.css";
import "@parergon/react/extras.css";
import "@parergon/react/packs.css";
import "./showcase.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
