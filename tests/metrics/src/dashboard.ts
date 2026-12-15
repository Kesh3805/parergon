/** The 100-node fixture (PRD §14 "Stream responsiveness") and the events streamed into it. */
import type { ComponentNode, JsonValue, StreamEvent, Surface } from "@parergon/core";

const KPIS = 60;
const rows = Array.from({ length: 12 }, (_, i) => ({ month: `2026-${String(i + 1).padStart(2, "0")}`, revenue: 180000 + i * 7300, orders: 2900 + i * 41 }));
export const MESSAGE = "bench";
const env = { v: 1 as const, messageId: MESSAGE, streamId: "bench" };

export function dashboard(): { surface: Surface; data: JsonValue } {
  const nodes: Record<string, ComponentNode> = {};
  const add = (id: string, type: string, props: Record<string, unknown>, children?: string[]) => {
    nodes[id] = { id, type, props, ...(children ? { children } : {}) } as ComponentNode;
    return id;
  };
  const top = [
    add("region", "Select", { label: "Region", stateKey: "region", options: ["North", "South", "West"], defaultValue: "North" }),
    add("target", "Slider", { label: "Target", stateKey: "target", min: 0, max: 100, step: 1, defaultValue: 40 }),
    add("notify", "Checkbox", { label: "Notify me", stateKey: "notify" }),
    add("tabs", "Tabs", { labels: ["First", "Second"], stateKey: "tab", defaultValue: 0 }, [add("tab0", "Text", { text: "First panel" }), add("tab1", "Text", { text: "Second panel" })]),
  ];
  for (let g = 0; g < KPIS / 6; g++) top.push(add(`grid${g}`, "Grid", { columns: 3 }, Array.from({ length: 6 }, (_, i) => add(`kpi${g * 6 + i}`, "Kpi", { label: `Metric ${g * 6 + i}`, value: { path: `/k/${g * 6 + i}` } }))));
  for (const i of [0, 1]) {
    top.push(add(`line${i}`, "LineChart", { title: `Trend ${i}`, x: "month", y: ["revenue"], unit: "USD", data: { path: "/rows" } }));
    top.push(add(`bar${i}`, "BarChart", { title: `Orders ${i}`, x: "month", y: ["orders"], data: { path: "/rows" } }));
    top.push(add(`table${i}`, "Table", { caption: `Detail ${i}`, columns: [{ key: "month", label: "Month" }, { key: "revenue", label: "Revenue", unit: "USD", align: "end" }], rows: { path: "/rows" } }));
  }
  while (Object.keys(nodes).length < 99) top.push(add(`text${Object.keys(nodes).length}`, "Text", { text: "A short line of supporting text." }));
  add("root", "Stack", { gap: "md" }, top);
  return { surface: { id: "dash", revision: 0, rootId: "root", nodes }, data: { k: Array.from({ length: KPIS }, (_, i) => i * 10), rows } };
}

export function opening(): StreamEvent[] {
  const { surface, data } = dashboard();
  return [
    { ...env, seq: 0, type: "message.start", data },
    { ...env, seq: 1, type: "text.delta", partId: "intro", delta: "Here is the **live** dashboard.\n\n" },
    { ...env, seq: 2, type: "surface.snapshot", surface },
    { ...env, seq: 3, type: "text.delta", partId: "outro", delta: "Notes so far: " },
  ] as StreamEvent[];
}

/**
 * Events that keep arriving, one kind after another: a value changes, the rows behind six charts
 * and tables change, a node's text changes, a node is added or removed again, or the text grows.
 */
export const KINDS = ["value", "rows", "node", "structure", "text"] as const;
export type Kind = (typeof KINDS)[number];
export const kindOf = (i: number): Kind => KINDS[i % KINDS.length]!;

export function updates(count: number): StreamEvent[] {
  let revision = 0;
  const root = dashboard().surface.nodes["root"]!;
  let added = false;
  return Array.from({ length: count }, (_, i) => {
    const seq = 4 + i;
    const kind = kindOf(i);
    if (kind === "rows") return { ...env, seq, type: "data.patch", ops: [{ op: "replace", path: `/rows/${i % 12}/revenue`, value: 150000 + i * 137 }] };
    if (kind === "structure") {
      added = !added;
      const ops = added ? [{ op: "upsert", node: { id: "extra", type: "Text", props: { text: `Added ${i}` } } }, { op: "upsert", node: { ...root, children: [...(root.children ?? []), "extra"] } }] : [{ op: "upsert", node: root }, { op: "remove", id: "extra" }];
      return { ...env, seq, type: "surface.patch", surfaceId: "dash", baseRevision: revision++, ops };
    }
    if (kind === "value") return { ...env, seq, type: "data.patch", ops: [{ op: "replace", path: `/k/${i % KPIS}`, value: 1000 + i }] };
    if (kind === "node") return { ...env, seq, type: "surface.patch", surfaceId: "dash", baseRevision: revision++, ops: [{ op: "upsert", node: { id: "tab0", type: "Text", props: { text: `First panel, update ${i}` } } }] };
    return { ...env, seq, type: "text.delta", partId: "outro", delta: `word${i} ` };
  }) as StreamEvent[];
}

/** 100 appends: each adds a node to the surface or text to the answer (PRD §14 "Stability"). */
export function appends(count: number): StreamEvent[] {
  const root = dashboard().surface.nodes["root"]!;
  let children = [...(root.children ?? [])];
  let revision = 0;
  return Array.from({ length: count }, (_, i) => {
    const seq = 4 + i;
    if (i % 2) return { ...env, seq, type: "text.delta", partId: "outro", delta: `appended ${i}. ` };
    children = [...children, `new${i}`];
    return { ...env, seq, type: "surface.patch", surfaceId: "dash", baseRevision: revision++, ops: [{ op: "upsert", node: { id: `new${i}`, type: "Text", props: { text: `Appended ${i}` } } }, { op: "upsert", node: { ...root, children } }] };
  }) as StreamEvent[];
}
