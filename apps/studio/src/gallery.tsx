/**
 * The quality gallery: every state of a component, side by side, with nothing around it. People look at it, and the
 * tests compare it with the pictures that were approved. ?type=Histogram&theme=dark&width=340&state=long
 */
import { createRoot } from "react-dom/client";
import "@fontsource-variable/familjen-grotesk";
import "@fontsource-variable/geist-mono";
import "@parergon/react/styles.css";
import "@parergon/react/extras.css";
import "@parergon/react/packs.css";
import "@parergon/react/agents.css";
import "katex/dist/katex.min.css";
import "./gallery.css";
import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { fixtureMessage } from "./catalog-fixtures.js";
import { everything } from "./everything.js";
import { specimensOf } from "./specimens.js";

const asked = new URLSearchParams(location.search);
const theme = asked.get("theme") === "dark" ? "dark" : "light";
const width = Math.min(1200, Math.max(240, Number(asked.get("width")) || 560));
const named = asked.get("type")?.split(",").filter((t) => Object.hasOwn(everything, t));
const types = named?.length ? named : Object.keys(everything);
const state = asked.get("state");
document.documentElement.dataset["theme"] = theme;
document.documentElement.dir = asked.get("dir") === "rtl" ? "rtl" : "ltr";

createRoot(document.getElementById("gallery")!).render(
  <main style={{ ["--w" as string]: `${width}px` }}>
    <h1>Every state of every component</h1>
    {types.map((type) => (
      <div key={type} className="of-one" data-of={type}>
        <h2>{type}</h2>
        <div className="specimens">
          {specimensOf(type)
            .filter((x) => !state || x.id === state)
            .map((x) => {
              const { message, data } = fixtureMessage(type, x.fixture);
              return (
                <figure key={x.id} data-specimen={`${type}-${x.id}`}>
                  <figcaption>{x.name}</figcaption>
                  <ParergonProvider registry={everything} theme={theme} actions={{ "catalog.demo": { handler: () => undefined } }}>
                    <ParergonMessage message={{ ...(message as object), id: `${type}-${x.id}` } as never} data={data} mode="planned" {...(x.annotations ? { annotations: x.annotations } : {})} />
                  </ParergonProvider>
                </figure>
              );
            })}
        </div>
      </div>
    ))}
  </main>,
);
