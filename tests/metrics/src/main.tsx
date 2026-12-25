/** The page under measurement. The Playwright spec drives it through `window.metrics`. */
import "@parergon/react/styles.css";
import "@parergon/react/extras.css";
import "@parergon/react/packs.css";
import "@parergon/react/agents.css";
import { replay, type JsonValue, type NormalizedMessageInput, type StreamEvent } from "@parergon/core";
import { createEngineStore, ParergonMessage, ParergonProvider, registryFromCatalog, type Catalog, type CatalogEntry, type ComponentRenderProps, type EngineStore, type HostAction, type ParergonMessageProps } from "@parergon/react";
import { useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import { FIXTURES, fixtureMessage } from "../../../apps/studio/src/catalog-fixtures";
import { everything } from "../../../apps/studio/src/everything";
import { CONVERSATIONS } from "../../../apps/showcase/src/conversations";
import { quizEntry } from "../../../apps/showcase/src/quiz";
import { eventsOf } from "../../../apps/showcase/src/stream";
import { appends, dashboard, kindOf, MESSAGE, opening, updates } from "./dashboard";

const compose = import.meta.glob<{ input: Record<string, unknown> }>("../../../packages/core/fixtures/compose/*.json", { eager: true, import: "default" });
const invalid = import.meta.glob<{ surface: unknown; limits?: object; expect: string }>("../../../packages/core/fixtures/invalid/*.json", { eager: true, import: "default" });
const nameOf = (path: string) => path.split("/").pop()!.replace(".json", "");
const byName = <T,>(files: Record<string, T>) => Object.fromEntries(Object.entries(files).map(([p, v]) => [nameOf(p), v]));
const COMPOSE = byName(compose);
const INVALID: Record<string, { surface: unknown; limits?: object; expect: string }> = byName(invalid);

/** The same catalog with every component counting its renders. */
let renders = 0;
const counted = (entry: CatalogEntry<never>): CatalogEntry<never> => {
  const Impl = entry.component as unknown as (p: ComponentRenderProps) => ReactNode;
  const Counted = (p: ComponentRenderProps) => {
    renders++;
    return <Impl {...p} />;
  };
  return { ...entry, component: Counted as never };
};
const base: Catalog = { ...everything, Quiz: quizEntry as never };
const countedCatalog: Catalog = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, counted(v)]));
/** The showcase brings a quiz of its own, which would stand in for the packaged one. */
const packaged: Catalog = { ...countedCatalog, Quiz: everything.Quiz! };
// One catalog for the store and the page, as the docs say. With two, each surface is checked and resolved twice.
const registry = registryFromCatalog(countedCatalog);
const actions: Record<string, HostAction> = Object.fromEntries(["choose_plan", "catalog.demo"].map((a) => [a, { handler: () => undefined }]));
const policy = { actions: Object.keys(actions) };

let root: Root | undefined;
function show(node: ReactNode, catalog: Catalog = countedCatalog) {
  root?.unmount();
  root = createRoot(document.getElementById("root")!);
  flushSync(() => root!.render(<ParergonProvider theme="light" registry={catalog} actions={actions}>{node}</ParergonProvider>));
}

/** Subscribes to the store beside the message, so its layout effect runs in the same commit. */
let onCommit: (() => void) | undefined;
function CommitProbe({ store }: { store: EngineStore }) {
  const version = useSyncExternalStore(store.subscribe, store.getVersion);
  useLayoutEffect(() => onCommit?.(), [version]);
  return null;
}

const nextPaint = () => new Promise<number>((resolve) => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => resolve(performance.now()); c.port2.postMessage(0); }));
const html = () => document.querySelector("#root .prg-message")!.innerHTML.replace(/_r_[0-9a-z]+_/g, "_id_");
const lastValueIndex = (count: number) => Math.max(...Array.from({ length: count }, (_, i) => i).filter((i) => kindOf(i) === "value"));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const must = (store: EngineStore, events: readonly StreamEvent[]) => {
  const errors = store.dispatch(events).diagnostics.filter((d) => d.severity === "error");
  if (errors.length) throw new Error(JSON.stringify(errors));
};

const CONTROL = "valid control";
let live: EngineStore | undefined;
let pending: StreamEvent[] = [];

const metrics = {
  nodeCount: () => Object.keys(dashboard().surface.nodes).length,

  /**
   * Streams updates on a fixed schedule and times each event to the reducer, the resolved frame,
   * the React commit and the next paint. Afterwards the page must equal a fresh mount of the same state.
   */
  async responsiveness(count: number, intervalMs: number) {
    const store = createEngineStore({ registry, policy });
    must(store, opening());
    show(<><ParergonMessage store={store} messageId={MESSAGE} mode="planned" /><CommitProbe store={store} /></>, countedCatalog);
    await sleep(1500);
    const samples: { kind: string; reducer: number; frame: number; commit: number; paint: number; renders: number; late: number }[] = [];
    performance.mark("updates-start");
    const start = performance.now();
    for (const [i, event] of updates(count).entries()) {
      await sleep(Math.max(0, start + i * intervalMs - performance.now()));
      const late = performance.now() - (start + i * intervalMs);
      renders = 0;
      const committed = new Promise<number>((resolve) => (onCommit = () => resolve(performance.now())));
      const t0 = performance.now();
      must(store, [event]);
      const reducer = performance.now() - t0;
      store.getFrame(MESSAGE, "dash"); // Kept by the store, so React does not pay for it again.
      const frame = performance.now() - t0 - reducer;
      const commit = (await committed) - t0;
      const count = renders;
      samples.push({ kind: kindOf(i), reducer, frame, commit, paint: (await nextPaint()) - t0, renders: count, late });
    }
    onCommit = undefined;
    const elapsed = performance.now() - start;
    await sleep(2000); // arrival marks go once they have played
    const patched = html();
    show(<ParergonMessage store={store} messageId={MESSAGE} mode="planned" />, countedCatalog);
    await sleep(800);
    return { samples, eventsPerSecond: (count * 1000) / elapsed, equalsFreshMount: patched === html(), lastValueShown: document.getElementById("root")!.textContent!.includes((1000 + lastValueIndex(count)).toLocaleString("en-US")) };
  },

  /** Times the same arithmetic again and again, with none of our code in it: how much this machine alone varies. */
  async control(count: number): Promise<number[]> {
    const times: number[] = [];
    for (let i = 0; i < count; i++) {
      await sleep(50);
      const t0 = performance.now();
      let sum = 0;
      for (let k = 0; k < 900_000; k++) sum += Math.sqrt(k);
      times.push(performance.now() - t0);
      if (sum < 0) throw new Error("never: keeps the loop from being removed");
    }
    return times;
  },

  /** Opens the dashboard and queues appends; `append` applies the next ones. */
  openForAppends(count: number) {
    live = createEngineStore({ registry, policy, record: true });
    must(live, opening());
    pending = appends(count);
    show(<ParergonMessage store={live} messageId={MESSAGE} mode="planned" />);
  },
  async append(n: number) {
    for (const e of pending.splice(0, n)) {
      must(live!, [e]);
      await nextPaint();
    }
  },
  localState: () => live!.getLocalState(MESSAGE, "dash"),
  /** Replays the recorded log into a fresh store, mounts it, and compares state and DOM. */
  async replayMatches() {
    await sleep(2000);
    const before = html();
    const again = replay(live!.getLog(), { registry, policy });
    const state = JSON.stringify(again.getSnapshot()) === JSON.stringify(live!.getSnapshot());
    show(<ParergonMessage store={again} messageId={MESSAGE} mode="planned" />);
    await sleep(800);
    return { state, dom: html() === before, log: live!.getLog().length };
  },

  cases: () => ({ catalog: Object.keys(FIXTURES), compose: Object.keys(COMPOSE), showcase: CONVERSATIONS.map((c) => c.id), invalid: Object.keys(INVALID), control: CONTROL }),

  /** Renders one fixture, with other host data when given, and returns the data behind it. */
  render(group: "catalog" | "compose" | "showcase", name: string, override?: JsonValue): JsonValue {
    let props: ParergonMessageProps;
    if (group === "catalog") {
      const { message, data } = fixtureMessage(name, FIXTURES[name]!);
      props = { message: message as unknown as NormalizedMessageInput, data, mode: "planned" };
    } else if (group === "compose") {
      const input = COMPOSE[name]!.input;
      props = { message: String(input["text"] ?? "Here is the answer."), data: override ?? ((input["data"] ?? {}) as JsonValue), descriptors: (input["descriptors"] ?? []) as never, mode: "auto" };
    } else {
      const { answer } = CONVERSATIONS.find((c) => c.id === name)!;
      const data = answer.data ?? answer.message.data;
      props = { message: answer.message, mode: answer.mode, ...(data === undefined ? {} : { data }), ...(answer.descriptors ? { descriptors: answer.descriptors } : {}) };
    }
    show(<ParergonMessage {...props} />, group === "showcase" ? countedCatalog : packaged);
    return (props.data ?? null) as JsonValue;
  },

  /** Long labels, big numbers and unbroken text: the content that breaks layouts. */
  renderStress() {
    const long = "Donaudampfschifffahrtsgesellschaftskapitaensmuetzenabzeichen";
    const rows = Array.from({ length: 8 }, (_, i) => ({ name: `${long} ${i}`, a: 123456789012.34 * (i + 1), b: -987654321 * i, c: 0.000123 }));
    const kpi = (id: string) => ({ id, type: "Kpi", props: { label: `${long} ${id}`, unit: "USD", value: { path: "/big" } } });
    const nodes = {
      root: { id: "root", type: "Stack", props: {}, children: ["grid", "table", "line", "bar", "donut", "tabs", "pick", "code", "note"] },
      grid: { id: "grid", type: "Grid", props: { columns: 3 }, children: ["k1", "k2", "k3"] },
      k1: kpi("k1"), k2: kpi("k2"), k3: kpi("k3"),
      table: { id: "table", type: "Table", props: { caption: long, columns: [{ key: "name", label: long }, ...["a", "b", "c"].map((key) => ({ key, label: `${long} ${key}`, unit: "USD", align: "end" }))], rows: { path: "/rows" } } },
      line: { id: "line", type: "LineChart", props: { title: long, x: "name", y: ["a", "b"], unit: "USD", data: { path: "/rows" } } },
      bar: { id: "bar", type: "BarChart", props: { title: long, x: "name", y: ["a"], unit: "USD", data: { path: "/rows" } } },
      donut: { id: "donut", type: "DonutChart", props: { title: long, label: "name", value: "a", data: { path: "/parts" } } },
      tabs: { id: "tabs", type: "Tabs", props: { labels: [long, `${long} 2`, `${long} 3`] }, children: ["t1", "t2", "t3"] },
      t1: { id: "t1", type: "Text", props: { text: long.repeat(4) } }, t2: { id: "t2", type: "Text", props: { text: "two" } }, t3: { id: "t3", type: "Text", props: { text: "three" } },
      pick: { id: "pick", type: "Select", props: { label: long, stateKey: "p", options: [long, `${long} 2`] } },
      code: { id: "code", type: "CodeBlock", props: { code: `const ${long} = "${long.repeat(3)}";`, language: "ts", title: `src/${long}/${long}.ts` } },
      note: { id: "note", type: "Callout", props: { tone: "info", title: long, text: long.repeat(3) } },
    };
    const text = `A long link https://example.com/${long.repeat(2)} and \`${long.repeat(2)}\`.\n\n| ${long} | B |\n|---|---|\n| ${long} | ${long} |\n\n$$x = ${"a + ".repeat(40)} b$$`;
    const problems: string[] = [];
    flushSync(() => undefined);
    show(<ParergonMessage message={{ id: "stress", data: { big: 123456789012.34, rows, parts: rows.slice(0, 4) } as never, parts: [{ type: "text", id: "t", text }, { type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "root", nodes } as never }] }} onDiagnostic={(d) => problems.push(`${d.code}: ${d.message}`)} />);
    return problems;
  },

  /** Streams prose, then an invalid surface, into the page; returns the expected and actual diagnostics. */
  renderInvalid(name: string) {
    // The control: a valid surface through the same path must render, or a refusal proves nothing.
    const fixture = name === CONTROL ? { expect: "", surface: { id: "ok", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Text", props: { text: "Valid." } } } } } : INVALID[name]!;
    // The core tests' registry calls its link component Link; the built-in catalog's is Citation.
    const surface: unknown = JSON.parse(JSON.stringify(fixture.surface).replaceAll('"type":"Link"', '"type":"Citation"'));
    const store = createEngineStore({ registry, policy: { actions: [] }, ...(fixture.limits ? { limits: fixture.limits } : {}) });
    const env = { v: 1, messageId: "x", streamId: "s" };
    show(<ParergonMessage store={store} messageId="x" mode="planned" />);
    store.dispatch({ ...env, seq: 0, type: "text.delta", partId: "t", delta: "The prose stays." });
    const codes = store.dispatch({ ...env, seq: 1, type: "surface.snapshot", surface }).diagnostics.map((d) => d.code as string);
    store.dispatch({ ...env, seq: 2, type: "message.end" });
    return { expected: fixture.expect, codes };
  },

  /**
   * Streams a showcase answer at its real pace. Returns the cumulative layout shift where supported,
   * the gaps between frames, and how many blocks played an arrival.
   */
  async playback(name: string) {
    const { answer } = CONVERSATIONS.find((c) => c.id === name)!;
    const store = createEngineStore({ registry, policy });
    show(<ParergonMessage store={store} messageId="cls" mode={answer.mode} {...(answer.descriptors ? { descriptors: answer.descriptors } : {})} />);
    const supported = PerformanceObserver.supportedEntryTypes.includes("layout-shift");
    const shifts: number[] = [];
    const take = (list: PerformanceEntryList) => shifts.push(...list.map((e) => (e as PerformanceEntry & { value: number }).value));
    const observer = new PerformanceObserver((l) => take(l.getEntries()));
    if (supported) observer.observe({ type: "layout-shift" });
    const frames: number[] = [];
    let last = performance.now();
    let running = true;
    let arrived = 0;
    const seen = new WeakSet<Element>();
    const tick = (now: number) => {
      frames.push(now - last);
      last = now;
      for (const el of document.querySelectorAll("[data-prg-arrive]")) if (!seen.has(el)) arrived += seen.add(el) ? 1 : 0;
      if (running) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    for (const e of eventsOf(answer, "cls")) {
      store.dispatch([e]);
      await sleep(e.type === "text.delta" ? 28 : 300);
    }
    await sleep(2000);
    running = false;
    take(observer.takeRecords());
    observer.disconnect();
    return { shift: supported ? shifts.reduce((a, b) => a + b, 0) : null, frames: frames.slice(1), arrived, left: document.querySelectorAll("[data-prg-arrive]").length };
  },
};

export type Metrics = typeof metrics;
(window as unknown as { metrics: Metrics }).metrics = metrics;
