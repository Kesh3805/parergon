import "@fontsource-variable/familjen-grotesk";
import "@parergon/react/styles.css";
import "../showcase.css";
import "./review.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Page } from "./Page";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
