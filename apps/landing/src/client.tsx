import "@fontsource-variable/familjen-grotesk";
import "@fontsource-variable/geist-mono";
import "@parergon/react/styles.css";
import "@parergon/react/extras.css";
import "@parergon/react/packs.css";
import "./landing.css";
import "./race.css";
import "./ribbon.css";
import { createRoot, hydrateRoot } from "react-dom/client";
import { Page } from "./Page";

const root = document.getElementById("root")!;
if (root.hasChildNodes()) hydrateRoot(root, <Page />);
else createRoot(root).render(<Page />);
