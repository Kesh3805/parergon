// @vitest-environment node
/**
 * Answers drawn on a server and taken over by a browser. The first half runs with no window at all, as a server
 * does; a page is made only when React takes over. Nothing may differ, or React throws the server's work away.
 */
// @ts-expect-error it comes without types
import { JSDOM } from "jsdom";
import { act, type ReactNode } from "react";
import { renderToReadableStream, renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { agentCatalog } from "../src/agents/index.js";
import { agentExamples } from "../src/agents/examples.js";
import { describeData } from "../src/describe.js";
import { extraCatalog } from "../src/extras.js";
import { createAnswer, formatCell, rowsOf } from "../src/headless.js";
import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type NormalizedMessageInput } from "../src/index.js";
import { Markdown } from "../src/markdown/index.js";
import { businessCatalog, designCatalog } from "../src/packs/index.js";
import { packExamples } from "../src/packs/examples.js";

const catalog = { ...defaultCatalog, ...extraCatalog, ...businessCatalog, ...designCatalog, ...agentCatalog };
const wrap = (children: ReactNode) => <ParergonProvider registry={catalog} markdown={Markdown} actions={{ "catalog.demo": { handler: () => undefined } }}>{children}</ParergonProvider>;
const result = { total_usd: 1303000, months: [{ month: "2026-04", revenue_usd: 398000 }, { month: "2026-05", revenue_usd: 421000 }, { month: "2026-06", revenue_usd: 484000 }], invoices: [{ customer: "Harbor", due_date: "2026-07-04T23:30:00Z", amount_usd: 18400 }, { customer: "Lind", due_date: "2026-07-11T00:10:00Z", amount_usd: 9250 }] };

const globals = ["window", "document", "HTMLElement", "Node", "navigator", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "IS_REACT_ACT_ENVIRONMENT"] as const;
let leave: (() => void) | undefined;
afterEach(() => leave?.());

/** Opens a page that holds the server's HTML, and lets React take it over. */
async function takeOver(html: string, app: ReactNode) {
  expect(typeof window).toBe("undefined");
  const page = new JSDOM(`<!doctype html><div id="root">${html}</div>`, { pretendToBeVisual: true });
  for (const name of globals) vi.stubGlobal(name, name === "window" ? page.window : name === "IS_REACT_ACT_ENVIRONMENT" ? true : (page.window as unknown as Record<string, unknown>)[name]);
  const wrong: string[] = [];
  const log = vi.spyOn(console, "error").mockImplementation((...args) => {
    const said = args.map(String).join(" ");
    // Only because the server and the browser share one process here.
    if (!said.startsWith("Detected multiple renderers")) wrong.push(said);
  });
  const root = page.window.document.getElementById("root")!;
  const { hydrateRoot } = await import("react-dom/client");
  let react!: ReturnType<typeof hydrateRoot>;
  await act(async () => {
    react = hydrateRoot(root, app, { onRecoverableError: (e) => void wrong.push(String(e)) });
  });
  leave = () => {
    act(() => react.unmount());
    log.mockRestore();
    vi.unstubAllGlobals();
    page.window.close();
    leave = undefined;
  };
  return { root, wrong };
}

const examples = Object.entries({ ...packExamples, ...agentExamples });

describe("on a server, then in a browser", () => {
  it("has the examples to check", () => expect(examples.length).toBeGreaterThan(20));

  it.each(examples)("%s is taken over as it is", async (_, { node, data }) => {
    const message = { id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "r", nodes: { r: { id: "r", ...node } } } }] } as unknown as NormalizedMessageInput;
    const app = wrap(<ParergonMessage message={message} data={data} />);
    const html = renderToString(app);
    expect(html).toContain("prg-node");
    const { wrong } = await takeOver(html, app);
    expect(wrong).toEqual([]);
  });

  it("an answer laid out by itself is taken over as it is, and does not arrive again", async () => {
    const app = wrap(<ParergonMessage message={"Up **21%**.\n\n| a | b |\n|---|---|\n| 1 | 2 |"} data={result} descriptors={describeData(result)} />);
    const html = renderToString(app);
    expect(html).toContain("$1,303,000");
    const { root, wrong } = await takeOver(html, app);
    expect(wrong).toEqual([]);
    expect(root.querySelector("[data-prg-arrive]")).toBeNull();
  });

  it("says the same day whatever the server's and the reader's time zones", () => {
    const before = process.env["TZ"];
    const draw = (zone: string) => {
      process.env["TZ"] = zone;
      return renderToString(wrap(<ParergonMessage data={result} descriptors={describeData(result)} />));
    };
    try {
      expect(new Set(["Pacific/Auckland", "America/Los_Angeles", "UTC"].map(draw)).size).toBe(1);
    } finally {
      if (before === undefined) delete process.env["TZ"];
      else process.env["TZ"] = before;
    }
  });

  it("gives two answers on one page ids that never clash, the same each time", () => {
    const app = wrap(<>{["a", "b"].map((id) => <ParergonMessage key={id} id={id} data={result} descriptors={describeData(result)} />)}</>);
    const html = renderToString(app);
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(2);
    expect(new Set(ids).size).toBe(ids.length);
    expect(renderToString(app)).toBe(html);
  });

  it("comes down a stream as it does in one piece", async () => {
    const app = wrap(<ParergonMessage message="Words." data={result} descriptors={describeData(result)} />);
    const stream = await renderToReadableStream(app);
    await stream.allReady;
    expect(await new Response(stream).text()).toBe(renderToString(app));
  });

  it("goes on streaming into a conversation the server drew", async () => {
    const store = createEngineStore({ registry: registryFromCatalog(catalog) });
    const send = (seq: number, event: object) => store.dispatch([{ v: 1, messageId: "m", streamId: "s", seq, ...event } as never]);
    send(0, { type: "message.start", data: { total: 5 } });
    send(1, { type: "text.delta", partId: "t", delta: "First words." });
    const app = wrap(<ParergonMessage store={store} messageId="m" />);
    const { root, wrong } = await takeOver(renderToString(app), app);
    const paragraph = root.querySelector("p");
    expect(paragraph?.textContent).toBe("First words.");
    await act(async () => {
      send(2, { type: "text.delta", partId: "t", delta: "\n\nMore." });
      send(3, { type: "surface.snapshot", surface: { id: "k", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Kpi", props: { label: "Total", value: { path: "/total" } } } } } });
      send(4, { type: "message.end" });
    });
    expect(root.querySelector("p")).toBe(paragraph);
    expect(root.textContent).toContain("More.");
    expect(root.querySelector(".prg-kpi")?.textContent).toContain("5");
    expect(wrong).toEqual([]);
  });

  it("an app's own components are taken over too", async () => {
    const Answer = createAnswer({ components: { Table: ({ props, idPrefix }) => <table id={idPrefix}><tbody>{rowsOf(props.rows).map((r, i) => <tr key={i}>{props.columns.map((c) => <td key={c.key}>{formatCell(r[c.key], c.unit)}</td>)}</tr>)}</tbody></table> } });
    const app = <Answer message="Words." data={result} descriptors={describeData(result)} />;
    const html = renderToString(app);
    expect(html).toContain("$1,303,000");
    const { wrong } = await takeOver(html, app);
    expect(wrong).toEqual([]);
  });
});
