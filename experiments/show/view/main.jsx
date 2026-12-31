import { App, applyDocumentTheme, applyHostFonts, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps/app-with-deps";
import { ParergonProvider } from "@parergon/react";
import { AskAnswer } from "@parergon/react/ask";
import { ToolAnswer } from "@parergon/react/tool-answer";
import "@parergon/react/styles.css";
import "@parergon/react/ask.css";
import "@parergon/react/tool-answer.css";
import "./view.css";
import { pick, spread } from "../src/shape.mjs";
import { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

const FOR_VIEW = "org.ostriumlabs.parergon/show";
const root = createRoot(document.getElementById("root"));
const app = new App({ name: "Parergon", version: "0.0.0" }, {});
let shown;
let theme = "auto";

/** The answer in words, as it stands on the page now. The assistant is told it, so that "why is that one so high?" is about what the person sees. */
const words = () => [...document.querySelectorAll(".prg-ask .prg-markdown, .prg-ask-answer .prg-markdown")].map((e) => e.innerText).join("\n").trim();
const changed = (ask) => requestAnimationFrame(() => {
  void app.updateModelContext({ content: [{ type: "text", text: `The person changed what is shown and now sees: ${words()}\nIt is worked out by: ${JSON.stringify(ask)}` }] }).catch(() => {});
});

/** A long result would push the conversation off the screen, so it starts with its top. */
const TALL = 560;
function Folded({ children }) {
  const box = useRef(null);
  const [tall, setTall] = useState(false);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const see = new ResizeObserver(() => setTall(box.current.firstElementChild?.scrollHeight > TALL * 1.25));
    if (box.current.firstElementChild) see.observe(box.current.firstElementChild);
    return () => see.disconnect();
  }, []);
  const folded = tall && !open;
  return (
    <>
      <div ref={box} className="fold" data-folded={folded || undefined} style={folded ? { maxHeight: TALL } : undefined} onFocus={(e) => { if (folded && e.target.getBoundingClientRect().top > TALL - 60) setOpen(true); }}>{children}</div>
      {tall ? <button type="button" className="more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Show less" : "Show all"}</button> : null}
    </>
  );
}

function Shown({ kind, answer, data, from, fields }) {
  const [full, setFull] = useState(false);
  return (
    <ParergonProvider theme={theme === "auto" ? undefined : theme}>
      {kind === "answer" ? <AskAnswer answer={answer} data={spread(data)} onChange={changed} /> : <Folded><ToolAnswer result={pick(data, fields)} /></Folded>}
      <details className="from" onToggle={(e) => setFull(e.currentTarget.open)}>
        <summary>From {from.tool}</summary>
        {full ? <><p>Called with <code>{JSON.stringify(from.args)}</code></p><pre>{JSON.stringify(data, null, 2).slice(0, 200_000)}</pre></> : null}
      </details>
    </ParergonProvider>
  );
}
const draw = () => shown && root.render(<Shown {...shown} />);
const host = (ctx) => {
  if (!ctx) return;
  if (ctx.theme) { theme = ctx.theme; applyDocumentTheme(ctx.theme); }
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
  const at = ctx.safeAreaInsets;
  if (at) document.body.style.padding = `${at.top}px ${at.right}px ${at.bottom}px ${at.left}px`;
  draw();
};

app.ontoolresult = (result) => {
  shown = result._meta?.[FOR_VIEW];
  // Not shown: the assistant was told why, and tries again or answers in words. Nothing is left standing here.
  if (shown) draw();
  else root.render(null);
};
app.onhostcontextchanged = host;
app.onteardown = async () => ({});
await app.connect();
host(app.getHostContext());
