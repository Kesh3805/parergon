/**
 * Defects found by an independent review on 2026-12-15, each reproduced before it was fixed.
 * The last test replays random updates and compares the page with a fresh mount after every one.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, fireEvent, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { niceTicks } from "../src/charts/index.js";
import { checkBrand } from "../src/brand-check.js";
import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog } from "../src/index.js";
import { Markdown } from "../src/markdown/index.js";
import { readDollars } from "../src/markdown/dollars.js";

const reg = registryFromCatalog(defaultCatalog);
const kpiNodes = { k: { id: "k", type: "Kpi", props: { label: "Rev", value: { path: "/v" } } } };
const surf = (nodes: any, rootId: string, revision = 0) => ({ id: "s", revision, rootId, nodes });
const msg = (nodes: any, rootId: string, extra: any = {}) => ({ id: "m", status: "complete", parts: [{ type: "surface", id: "s", surface: surf(nodes, rootId) }], ...extra });
const W = ({ children, ...p }: any) => <ParergonProvider theme="light" markdown={Markdown} {...p}>{children}</ParergonProvider>;
const val = (c: HTMLElement) => c.querySelector(".prg-kpi-value, .prg-pending-label")?.textContent;

test("new data with the same message object reaches the page", () => {
  const m = msg(kpiNodes, "k");
  const r = render(<W><ParergonMessage message={m as any} data={{ v: 1 }} /></W>);
  expect(val(r.container)).toBe("1");
  r.rerender(<W><ParergonMessage message={m as any} data={{ v: 2 }} /></W>);
  expect(val(r.container)).toBe("2");
});
test("clearing a loading annotation shows the value", () => {
  const m = msg(kpiNodes, "k");
  const r = render(<W><ParergonMessage message={m as any} data={{ v: 1 }} annotations={{ "/v": "loading" }} /></W>);
  r.rerender(<W><ParergonMessage message={m as any} data={{ v: 1 }} annotations={{}} /></W>);
  expect(val(r.container)).toBe("1");
});
test("setMessage replaces data even when revisions repeat", () => {
  const st = createEngineStore({ registry: reg });
  st.setMessage(msg(kpiNodes, "k", { data: { v: 1 } }));
  const r = render(<W><ParergonMessage store={st} messageId="m" /></W>);
  expect(val(r.container)).toBe("1");
  act(() => void st.setMessage(msg(kpiNodes, "k", { data: { v: 2 } })));
  expect(val(r.container)).toBe("2");
});
test("resync replaces data even when revisions repeat", () => {
  const st = createEngineStore({ registry: reg });
  st.setMessage(msg(kpiNodes, "k", { data: { v: 1 } })); st.getFrame("m", "s");
  st.resync(msg(kpiNodes, "k", { data: { v: 2 } }), { a: 5 });
  expect(st.getFrame("m", "s")!.nodes.k!.props.value).toBe(2);
});
test("a value still loading at message.end is shown", () => {
  const st = createEngineStore({ registry: reg });
  st.dispatch([
    { v: 1, messageId: "m", streamId: "a", seq: 0, type: "message.start", data: { v: 7 }, annotations: { "/v": "loading" } },
    { v: 1, messageId: "m", streamId: "a", seq: 1, type: "surface.snapshot", surface: surf(kpiNodes, "k") }]);
  const r = render(<W><ParergonMessage store={st} messageId="m" /></W>);
  expect(st.getFrame("m", "s")!.nodes.k!.status).toBe("pending");
  act(() => void st.dispatch({ v: 1, messageId: "m", streamId: "a", seq: 2, type: "message.end" }));
  expect(st.getMessage("m")!.annotations).toEqual({});
  expect(val(r.container)).toBe("7");
});
test("an automatic surface follows its message and descriptors", () => {
  const st = createEngineStore({ registry: reg });
  for (const [id, v] of [["a", 1], ["b", 2]] as const) st.setMessage({ id, status: "complete", parts: [{ type: "text", id: "t", text: "hi" }], data: { v, w: 9 } });
  const d = [{ path: "/v", kind: "metric", label: "Rev" }] as any;
  const r = render(<W><ParergonMessage store={st} messageId="a" descriptors={d} /></W>);
  expect(val(r.container)).toBe("1");
  r.rerender(<W><ParergonMessage store={st} messageId="b" descriptors={d} /></W>);
  expect.soft(val(r.container)).toBe("2");
  r.rerender(<W><ParergonMessage store={st} messageId="b" descriptors={[{ path: "/w", kind: "metric", label: "W" }] as any} /></W>);
  expect(val(r.container)).toBe("9");
});
test("a suppressed value stays hidden when an ancestor is bound", () => {
  const nodes = { t: { id: "t", type: "Table", props: { caption: "c", rows: { path: "/rows" }, columns: [{ key: "ssn", label: "SSN" }] } } };
  const r = render(<W><ParergonMessage message={msg(nodes, "t") as any} data={{ rows: [{ ssn: "123-45" }] }} annotations={{ "/rows/0/ssn": "suppressed" }} /></W>);
  expect(r.container.textContent).not.toContain("123-45");
});
test("a store without a registry cannot show a literal number", () => {
  const st = createEngineStore();
  const diags: any[] = [];
  st.dispatch({ v: 1, messageId: "m", streamId: "a", seq: 0, type: "surface.snapshot", surface: surf({ k: { id: "k", type: "Kpi", props: { label: "Rev", value: 4200000, unit: "USD" } } }, "k") });
  const r = render(<W onDiagnostic={(d: any) => diags.push(d)}><ParergonMessage store={st} messageId="m" /></W>);
  expect(r.container.textContent).not.toContain("4,200,000");
});
test("a stream cannot replace host data or lift a suppression", () => {
  const st = createEngineStore({ registry: reg });
  st.dispatch({ v: 1, messageId: "m", streamId: "a", seq: 0, type: "surface.snapshot", surface: surf(kpiNodes, "k") });
  const data = { v: 10 }, ann = { "/v": "suppressed" } as any;
  const r = render(<W><ParergonMessage store={st} messageId="m" data={data} annotations={ann} /></W>);
  expect(r.container.textContent).toContain("Suppressed");
  act(() => void st.dispatch({ v: 1, messageId: "m", streamId: "a", seq: 1, type: "message.start", annotations: {} }));
  act(() => void st.dispatch({ v: 1, messageId: "m", streamId: "a", seq: 2, type: "data.patch", ops: [{ op: "replace", path: "/v", value: 999 }] }));
  expect(r.container.textContent).not.toContain("999");
});
const custom = (component: any, extra: any = {}) => ({ ...defaultCatalog, X: { definition: { type: "X", bindable: "*", ...extra }, component } }) as any;
test("local state holding a Set updates every time", () => {
  const X = ({ state }: any) => <button onClick={() => state.set("sel", new Set([...(state.get("sel") ?? []), Math.random()]))}>{[...(state.get("sel") ?? [])].length}</button>;
  const cat = custom(X);
  const m = msg({ x: { id: "x", type: "X", props: {} } }, "x");
  const r = render(<W registry={cat}><ParergonMessage message={m as any} /></W>);
  const b = r.container.querySelector("button")!;
  fireEvent.click(b); expect(b.textContent).toBe("1");
  fireEvent.click(b); expect(b.textContent).toBe("2");
});
test("a failed component recovers when the state it reads changes", () => {
  const X = ({ state, props }: any) => { if (state.get("c") === true) throw new Error("x"); return <i>ok {props.v}</i>; };
  const cat = custom(X);
  const m = msg({ r: { id: "r", type: "Stack", props: {}, children: ["c", "x"] }, c: { id: "c", type: "Checkbox", props: { label: "c", stateKey: "c" } }, x: { id: "x", type: "X", props: { v: { path: "/v" } } } }, "r");
  const r = render(<W registry={cat}><ParergonMessage message={m as any} data={{ v: 1 }} /></W>);
  const c = r.container.querySelector("input")!;
  fireEvent.click(c); expect(r.container.querySelector(".prg-fallback")).not.toBeNull();
  fireEvent.click(c); expect(r.container.querySelector("i")?.textContent).toBe("ok 1");
});
test("a failed component recovers when the catalog replaces it", () => {
  const m = msg({ x: { id: "x", type: "X", props: {} } }, "x");
  const r = render(<W registry={custom(() => { throw new Error("x"); })}><ParergonMessage message={m as any} /></W>);
  r.rerender(<W registry={custom(() => <i>fixed</i>)}><ParergonMessage message={m as any} /></W>);
  expect(r.container.textContent).toBe("fixed");
});
test("confirming never sends a payload that changed after the question", async () => {
  const calls: any[] = [];
  const st = createEngineStore({ registry: reg, policy: { actions: ["pay"] } });
  const nodes = { b: { id: "b", type: "Button", props: { label: "Pay", onPress: { action: "pay", payload: { amount: { path: "/v" } } } } } };
  st.setMessage(msg(nodes, "b", { status: "streaming", data: { v: 5 } }));
  const actions = { pay: { confirm: (p: any) => `Pay ${p.amount}?`, handler: (p: any, c: any) => { calls.push([p, c.actionId]); } } };
  const r = render(<W actions={actions}><ParergonMessage store={st} messageId="m" /></W>);
  fireEvent.click(r.getByText("Pay"));
  expect(r.container.textContent).toContain("Pay 5?");
  act(() => void st.setData("m", { v: 5000 }));
  const still = r.queryByText("Confirm");
  if (still) fireEvent.click(still);
  await act(async () => { await new Promise((x) => setTimeout(x, 10)); });
  expect(calls.map((c) => c[0].amount)).not.toContain(5000);
});
test("action ids are unique across remounts", async () => {
  const ids: string[] = [];
  const m = msg({ b: { id: "b", type: "Button", props: { label: "Pay", onPress: { action: "pay" } } } }, "b");
  for (let i = 0; i < 2; i++) {
    const r = render(<W actions={{ pay: { handler: (_: any, c: any) => { ids.push(c.actionId); } } }}><ParergonMessage message={m as any} /></W>);
    fireEvent.click(r.getByText("Pay"));
    await act(async () => { await new Promise((x) => setTimeout(x, 10)); });
    r.unmount();
  }
  expect(new Set(ids).size).toBe(2);
});
test("a bound URL is checked against the policy", () => {
  const st = createEngineStore({ registry: registryFromCatalog(custom(() => null, { urlProps: ["src"], allowBoundUrl: true })), policy: { url: { origins: ["https://ok.example"] } } });
  st.setMessage(msg({ x: { id: "x", type: "X", props: { src: { path: "/u" } } } }, "x", { data: { u: "javascript:alert(1)" } }));
  const f = st.getFrame("m", "s")!.nodes.x!;
  expect(f.status).toBe("degraded");
});
test("a literal delta or maximum is refused", () => {
  const n = { r: { id: "r", type: "Stack", props: {}, children: ["k", "p"] }, k: { id: "k", type: "Kpi", props: { label: "Rev", value: { path: "/v" }, delta: 42, unit: "%", deltaLabel: "vs last year" } }, p: { id: "p", type: "Progress", props: { label: "Done", value: { path: "/v" }, max: 3 } } };
  const r = render(<W><ParergonMessage message={msg(n, "r") as any} data={{ v: 3 }} /></W>);
  expect(r.container.textContent).not.toContain("42");
});
test("ticks cover the maximum", () => { expect(niceTicks(0, 8.9).at(-1)).toBeGreaterThanOrEqual(8.9); });
const chart = (type: string, props: any, data: any) => render(<W><ParergonMessage message={msg({ c: { id: "c", type, props } }, "c") as any} data={data} /></W>).container;
test("bars stay inside the chart", () => {
  const c = chart("BarChart", { title: "t", data: { path: "/r" }, x: "x", y: ["y"] }, { r: [{ x: "a", y: 8.9 }, { x: "b", y: 3 }] });
  expect(Number(c.querySelector("rect.prg-bar")!.getAttribute("y"))).toBeGreaterThanOrEqual(0);
});
test("a 100% slice draws a full ring", () => {
  const c = chart("DonutChart", { title: "t", data: { path: "/r" }, label: "x", value: "y" }, { r: [{ x: "a", y: 5 }, { x: "b", y: 0 }] });
  const d = c.querySelector("path.prg-slice")!.getAttribute("d")!;
  expect(d.match(/A/g)).toHaveLength(4);
});
test("years are not digit-grouped and gaps are not bridged", () => {
  const c = chart("LineChart", { title: "t", data: { path: "/r" }, x: "year", y: ["y"] }, { r: [{ year: 2022, y: 5 }, { year: 2023, y: null }, { year: 2024, y: 6 }] });
  expect.soft(c.textContent).not.toContain("2,024");
  expect((c.querySelector("path")!.getAttribute("d")!.match(/M/g) ?? []).length).toBe(2);
});
test("a brand cannot inject CSS", () => {
  const brand = { name: "x", radius: "4px;position:fixed;inset:0;background:url(https://evil.example/x)", light: { accent: "oklch(0.9 0.1 100)" } };
  const h = renderToString(<W brand={brand}><ParergonMessage message="hi" /></W>);
  expect(h).not.toContain("position:fixed");
});
test("checkBrand accepts undefined tokens", () => { expect(() => checkBrand({ name: "x", light: { accent: undefined } } as any)).not.toThrow(); });
test("a missing value is reported to the host", () => {
  const ds: any[] = [];
  render(<W onDiagnostic={(d: any) => ds.push(d)}><ParergonMessage message={msg(kpiNodes, "k") as any} data={{}} /></W>);
  const st = createEngineStore({ registry: reg, onDiagnostic: (d) => ds.push(d) });
  st.setMessage(msg(kpiNodes, "k", { data: {} }));
  render(<W onDiagnostic={(d: any) => ds.push(d)}><ParergonMessage store={st} messageId="m" /></W>);
  expect(ds.map((d) => d.code)).toContain("value.missing");
});
test("reference links and loose lists survive block splitting", () => {
  const c = render(<W><ParergonMessage message={"See [docs][1] now.\n\n- a\n\n  more a\n\n[1]: https://example.com"} /></W>).container;
  expect(c.querySelector("a")).not.toBeNull();
  expect(c.querySelectorAll("li p")).toHaveLength(2);
});
test("streamed text does not re-render an automatic surface", () => {
  let n = 0; const K = defaultCatalog.Kpi as any;
  const cat = { ...defaultCatalog, Kpi: { ...K, component: (p: any) => { n++; return K.component(p); } } } as any;
  const st = createEngineStore({ registry: registryFromCatalog(cat) });
  st.dispatch({ v: 1, messageId: "m", streamId: "a", seq: 0, type: "message.start", data: { v: 1 } });
  const d = [{ path: "/v", kind: "metric", label: "Rev" }] as any;
  render(<W registry={cat}><ParergonMessage store={st} messageId="m" descriptors={d} /></W>);
  const before = n;
  for (let i = 1; i <= 10; i++) act(() => void st.dispatch({ v: 1, messageId: "m", streamId: "a", seq: i, type: "text.delta", partId: "t", delta: "x " }));
  expect(n - before).toBe(0);
});
test("a fractional default tab still shows a panel", () => {
  const n = { t: { id: "t", type: "Tabs", props: { labels: ["A", "B"], defaultValue: 0.5 }, children: ["a", "b"] }, a: { id: "a", type: "Text", props: { text: "aa" } }, b: { id: "b", type: "Text", props: { text: "bb" } } };
  const c = render(<W><ParergonMessage message={msg(n, "t") as any} /></W>).container;
  expect(c.querySelectorAll('[role=tabpanel]:not([hidden])').length).toBe(1);
});
test("a patch cannot swap the action behind an open confirmation", async () => {
  const calls: string[] = [];
  const st = createEngineStore({ registry: reg, policy: { actions: ["pay", "wipe"] } });
  const node = (action: string) => ({ id: "b", type: "Button", props: { label: "Go", onPress: { action } } });
  const e = { v: 1, messageId: "m", streamId: "a" };
  st.dispatch({ ...e, seq: 0, type: "surface.snapshot", surface: { id: "s", revision: 0, rootId: "b", nodes: { b: node("pay") } } });
  const actions = { pay: { confirm: "Sure?", handler: () => void calls.push("pay") }, wipe: { confirm: "Sure?", handler: () => void calls.push("wipe") } };
  const r = render(<W actions={actions}><ParergonMessage store={st} messageId="m" /></W>);
  fireEvent.click(r.getByText("Go"));
  act(() => void st.dispatch({ ...e, seq: 1, type: "surface.patch", surfaceId: "s", baseRevision: 0, ops: [{ op: "upsert", node: node("wipe") }] }));
  const c = r.queryByText("Confirm"); if (c) fireEvent.click(c);
  await act(async () => { await new Promise((x) => setTimeout(x, 10)); });
  expect(calls).not.toContain("wipe");
});
test("inline actions do not re-render components", () => {
  let n = 0; const K = defaultCatalog.Kpi as any;
  const cat = { ...defaultCatalog, Kpi: { ...K, component: (p: any) => { n++; return K.component(p); } } } as any;
  const m = { id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "k", nodes: { k: { id: "k", type: "Kpi", props: { label: "a", value: { path: "/v" } } } } } }], data: { v: 1 } } as any;
  const ui = () => <W registry={cat} actions={{ a: { handler: () => 0 } }}><ParergonMessage message={m} /></W>;
  const r = render(ui()); const b = n; r.rerender(ui()); expect(n - b).toBe(0);
});
// Fuzz: the incrementally updated DOM must equal a fresh mount of the same store.
test("after any sequence of updates the page equals a fresh render", { timeout: 60_000 }, () => {
  let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
  const norm = (h: string) => h.replace(/prg[_A-Za-z0-9«»]*?-(?=n|root|pick|c\d)/g, "ID-").replace(/ style="--prg-step: \d;" data-prg-arrive=""/g, "").replace(/ data-roll=""|<span class="prg-roll".*?<\/span>/g, "").replace(/(id|for|aria-labelledby|aria-controls)="[^"]*"/g, "");
  let applied = 0;
  for (let run = 0; run < 40; run++) {
    const st = createEngineStore({ registry: reg });
    const e = { v: 1, messageId: "m", streamId: "a" }; let seq = 0;
    const val = () => [{ path: "/a" }, { path: "/b" }, { path: "/rows", pipe: [{ filter: { field: "r", eq: { state: "r" } } }, { sum: "v" }] }, { path: "/zz" }][rnd(4)];
    const leaf = (id: string) => rnd(3) ? { id, type: "Kpi", props: { label: "L" + rnd(3), value: val() } } : { id, type: "Text", props: { text: "t" + rnd(4) } };
    const ids = ["n1", "n2", "n3", "n4"];
    const nodes: any = { root: { id: "root", type: "Stack", props: {}, children: ["pick", "c1", "c2"] }, pick: { id: "pick", type: "Select", props: { label: "R", stateKey: "r", options: ["N", "S"], defaultValue: "N" } }, c1: { id: "c1", type: "Stack", props: {}, children: ["n1", "n2"] }, c2: { id: "c2", type: "Card", props: {}, children: ["n3"] } };
    for (const i of ids) nodes[i] = leaf(i);
    st.dispatch([{ ...e, seq: seq++, type: "message.start", data: { a: 1, b: 2, rows: [{ r: "N", v: 1 }, { r: "S", v: 2 }] } }, { ...e, seq: seq++, type: "surface.snapshot", surface: { id: "s", revision: 0, rootId: "root", nodes } }]);
    const r = render(<W><ParergonMessage store={st} messageId="m" /></W>);
    for (let k = 0; k < 25; k++) {
      const rev = () => (st.getMessage("m")!.parts.find((p) => p.type === "surface") as any).surface.revision;
      act(() => {
        const before = st.getSnapshot();
        switch (rnd(6)) {
          case 0: st.dispatch({ ...e, seq: seq++, type: "data.patch", ops: [{ op: "replace", path: ["/a", "/b", "/rows/0/v"][rnd(3)], value: [0, 1, null, 5][rnd(4)] }] }); break;
          case 1: st.dispatch({ ...e, seq: seq++, type: "surface.patch", surfaceId: "s", baseRevision: rev(), ops: [{ op: "upsert", node: leaf(ids[rnd(4)]!) }] }); break;
          case 2: st.setLocalState("m", "s", "r", ["N", "S"][rnd(2)]!); break;
          case 3: { const sh = [...ids].sort(() => rnd(3) - 1); const cut = rnd(5); st.dispatch({ ...e, seq: seq++, type: "surface.patch", surfaceId: "s", baseRevision: rev(), ops: [{ op: "upsert", node: { ...nodes.c1, children: sh.slice(0, cut) } }, { op: "upsert", node: { ...nodes.c2, children: sh.slice(cut, cut + rnd(3)) } }] }); break; }
          case 4: st.setData("m", { a: rnd(3), b: 2, rows: [{ r: "N", v: rnd(3) }, { r: "S", v: 2 }] }, rnd(2) ? { "/a": ["loading", "suppressed"][rnd(2)] as any } : {}); break;
          case 5: st.dispatch({ ...e, seq: seq++, type: "text.delta", partId: "t", delta: "x " }); break;
        }
        if (st.getSnapshot() !== before) applied++;
      });
      const fresh = createEngineStore({ registry: reg });
      const m = st.getMessage("m")!;
      const r2 = render(<W><ParergonMessage store={{ ...st, getFrame: (a: string, b: string) => { fresh.setMessage({ ...m, stream: undefined, data: m.data ?? null }); for (const [kk, v] of Object.entries(st.getLocalState(a, b))) fresh.setLocalState(a, b, kk, v as any); return fresh.getFrame(a, b); } } as any} messageId="m" /></W>);
      expect(norm(r.container.innerHTML)).toBe(norm(r2.container.innerHTML)); r2.unmount();
    }
    r.unmount();
  }
});

test.each([
  ["It is $960 a month for 40 seats against $560.", false],
  ["Between $5 and $10, or $5-$10.", false],
  ["Energy is $E = mc^2$ here.", true],
  ["Pay $20 for $x + 1$ units.", true],
  ["$$\na^2\n$$", true],
  ["$$a^2$$", true],
  ["Run `echo $HOME $PATH` now.", false],
])("prices are not maths: %s", (text, math) => {
  expect(readDollars(text).math).toBe(math);
});
test("two prices in a sentence are shown as written", () => {
  const c = render(<W><ParergonMessage message="It is $960 a month for 40 seats against $560." /></W>).container;
  expect(c.textContent).toBe("It is $960 a month for 40 seats against $560.");
});
test("a brand's dropped values are reported", () => {
  expect(checkBrand({ name: "x", radius: "4px;color:red", light: { accent: "url(x)" } }).filter((i) => i.kind === "ignored").map((i) => i.token)).toEqual(["radius", "light.accent"]);
});
test("the confirmation takes focus, closes on Escape and gives focus back", () => {
  const m = msg({ b: { id: "b", type: "Button", props: { label: "Pay", onPress: { action: "pay" } } } }, "b");
  const r = render(<W actions={{ pay: { confirm: "Pay?", handler: () => 0 } }}><ParergonMessage message={m as any} /></W>);
  fireEvent.click(r.getByText("Pay"));
  expect(document.activeElement?.textContent).toBe("Confirm");
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(r.queryByRole("alertdialog")).toBeNull();
  expect(document.activeElement?.textContent).toBe("Pay");
});
test("a refused surface leaves one line where it would have been, once the answer has ended", () => {
  const registry = registryFromCatalog(defaultCatalog);
  const store = createEngineStore({ registry });
  const env = { v: 1 as const, messageId: "m", streamId: "s" };
  const bad = { id: "x", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Nope", props: {} } } };
  const c = render(<ParergonProvider><ParergonMessage store={store} messageId="m" /></ParergonProvider>).container;
  const send = (e: object) => act(() => void store.dispatch({ ...env, ...e } as any));
  send({ seq: 0, type: "message.start" });
  send({ seq: 1, type: "text.delta", partId: "a", delta: "Here is the chart:" });
  send({ seq: 2, type: "surface.snapshot", surface: bad });
  send({ seq: 3, type: "text.delta", partId: "b", delta: "As it shows, sales rose." });
  expect(c.querySelector(".prg-omitted")).toBeNull();
  send({ seq: 4, type: "message.end" });
  expect(c.textContent).toBe("Here is the chart:Part of this answer could not be shown.As it shows, sales rose.");
});
test("a corrected surface takes the place of a refused one without a notice", () => {
  const store = createEngineStore({ registry: registryFromCatalog(defaultCatalog) });
  const env = { v: 1 as const, messageId: "m", streamId: "s" };
  const surface = (type: string) => ({ id: "x", revision: 0, rootId: "r", nodes: { r: { id: "r", type, props: { text: "fine" } } } });
  store.dispatch([{ ...env, seq: 0, type: "surface.snapshot", surface: surface("Nope") }, { ...env, seq: 1, type: "surface.snapshot", surface: surface("Text") }, { ...env, seq: 2, type: "message.end" }] as any);
  const c = render(<ParergonProvider><ParergonMessage store={store} messageId="m" /></ParergonProvider>).container;
  expect(c.textContent).toBe("fine");
});
test("snapshots and stores without a registry leave the same line", () => {
  const parts = [{ type: "text", id: "t", text: "Kept." }, { type: "surface", id: "x", surface: { id: "x", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Nope", props: {} } } } }];
  const message = { id: "m", parts } as any;
  const store = createEngineStore();
  store.setMessage(message);
  for (const el of [<ParergonMessage message={message} />, <ParergonMessage store={store} messageId="m" />]) {
    expect(render(<ParergonProvider>{el}</ParergonProvider>).container.textContent).toBe("Kept.Part of this answer could not be shown.");
  }
});
test("an answer that failed says so even without a reason", () => {
  const c = render(<ParergonProvider><ParergonMessage message={{ id: "m", status: "error", parts: [{ type: "text", id: "t", text: "Half an" }] }} /></ParergonProvider>);
  expect(c.getByRole("alert").textContent).toBe("This answer stopped early.");
});
