/** An answer to take away: the least React that draws it, the same with its events replayed, a JSONL event log and a Vitest test. */
import { agentCatalog } from "@parergon/react/agents";
import { extraCatalog } from "@parergon/react/extras";
import { businessCatalog } from "@parergon/react/packs";
import type { Diagnostic } from "@parergon/core";
import type { Scenario } from "./trace.js";

export type ExportKind = "react" | "replay" | "jsonl" | "vitest";

/** Catalogs outside the default one, and the styles each needs after styles.css, in order. */
const MORE = [
  { name: "extraCatalog", from: "extras", holds: extraCatalog, css: ["extras"] },
  { name: "businessCatalog", from: "packs", holds: businessCatalog, css: ["extras", "packs"] },
  { name: "agentCatalog", from: "agents", holds: agentCatalog, css: ["extras", "packs", "agents"] },
] as const;
/** What the pasted code has to import for the components this answer uses. */
function catalogFor({ events }: Scenario) {
  const types = new Set(events.flatMap((e) => (e.type === "surface.snapshot" ? Object.values((e.surface as { nodes: Record<string, { type: string }> }).nodes).map((n) => n.type) : [])));
  const more = MORE.filter((m) => [...types].some((t) => Object.hasOwn(m.holds, t)));
  return {
    name: more.length ? "catalog" : "defaultCatalog",
    imports: more.map((m) => `import { ${m.name} } from "@parergon/react/${m.from}";\n`).join(""),
    styles: [...new Set(more.flatMap((m) => m.css))].map((f) => `import "@parergon/react/${f}.css";\n`).join(""),
    made: more.length ? `\nconst catalog = { ...defaultCatalog, ${more.map((m) => `...${m.name}`).join(", ")} };\n` : "",
  };
}

const nodesIn = ({ events }: Scenario) => events.flatMap((e) => (e.type === "surface.snapshot" ? Object.values((e.surface as { nodes: Record<string, { props: unknown }> }).nodes) : []));

/** Every string held under `key`, however deep. */
function held(value: unknown, key: string, out = new Set<string>()): Set<string> {
  if (value !== null && typeof value === "object")
    for (const [k, v] of Object.entries(value)) {
      if (k === key && typeof v === "string") out.add(v);
      else held(v, key, out);
    }
  return out;
}

/** The host actions this answer can call. Most call none. */
export const actionsIn = (scenario: Scenario): string[] => [...held(nodesIn(scenario).map((n) => n.props), "action")].sort();

/** The part of the data the answer reads. The rest is the app's business, not the example's. */
function dataFor(scenario: Scenario): unknown {
  const start = scenario.events[0];
  const data = start?.type === "message.start" ? (start.data as unknown) : undefined;
  if (data === null || typeof data !== "object" || Array.isArray(data)) return data;
  const read = [...held(nodesIn(scenario), "path"), ...(scenario.descriptors ?? []).map((d) => d.path)];
  if (read.some((p) => p === "" || p === "/")) return data;
  const keys = new Set(read.filter((p) => p.startsWith("/")).map((p) => p.split("/")[1]!.replace(/~1/g, "/").replace(/~0/g, "~")));
  return Object.fromEntries(Object.entries(data).filter(([k]) => keys.has(k)));
}

/** JSON as a person would write it: what fits on a line stays on one. */
function code(value: unknown, pad = ""): string {
  const flat = (v: unknown): string =>
    Array.isArray(v) ? `[${v.map(flat).join(", ")}]` : v !== null && typeof v === "object" ? `{ ${Object.entries(v).map(([k, x]) => `${name(k)}: ${flat(x)}`).join(", ")} }` : JSON.stringify(v);
  const name = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));
  const line = flat(value);
  if (value === null || typeof value !== "object" || line.length + pad.length <= 88) return line.replace(/\{ {2}\}/g, "{}");
  const deeper = `${pad}  `;
  const inside = Array.isArray(value) ? value.map((v) => deeper + code(v, deeper)) : Object.entries(value).map(([k, v]) => `${deeper}${name(k)}: ${code(v, deeper)}`);
  const [open, close] = Array.isArray(value) ? "[]" : "{}";
  return `${open}\n${inside.join(",\n")},\n${pad}${close}`;
}

/** The least code that draws this answer: its message, its data, and one component. */
function smallest(scenario: Scenario, actions: readonly string[], brand: string | undefined): string {
  const text = scenario.events.flatMap((e) => (e.type === "text.delta" ? [e.delta] : [])).join("");
  const surfaces = scenario.events.some((e) => e.type === "surface.snapshot");
  const parts: { type: string; id: string; text?: string; surface?: unknown }[] = [];
  for (const e of scenario.events) {
    if (e.type === "text.delta") {
      const last = parts.at(-1);
      if (last?.type === "text" && last.id === e.partId) last.text += e.delta;
      else parts.push({ type: "text", id: e.partId, text: e.delta });
    } else if (e.type === "surface.snapshot") parts.push({ type: "surface", id: e.surface.id, surface: e.surface });
  }
  const used = catalogFor(scenario);
  const data = dataFor(scenario);
  const described = scenario.descriptors?.length ? scenario.descriptors : undefined;
  const provider = [...(brand ? [` brand={brands.${brand}}`] : []), ...(used.made ? [" registry={catalog}"] : []), ...(actions.length ? [" actions={actions}"] : [])].join("");
  const props = ["message={message}", ...(data === undefined ? [] : ["data={data}"]), ...(described ? ["descriptors={descriptors}"] : []), ...(scenario.mode === "auto" ? [] : [`mode="${scenario.mode}"`])].join(" ");
  const names = [...(described ? ["type DataDescriptor"] : []), ...(used.made ? ["defaultCatalog"] : []), ...(actions.length ? ["type HostAction"] : []), ...(surfaces ? ["type NormalizedMessageInput"] : []), "ParergonMessage", ...(provider ? ["ParergonProvider"] : [])];
  const blocks = [
    ...(data === undefined ? [] : [`// Your data. The model never has to see it.\nconst data = ${code(data)};`]),
    ...(described ? [`// What the data is. Parergon picks a layout from this when the model sends none.\nconst descriptors: DataDescriptor[] = ${code(described)};`] : []),
    surfaces ? `// What the model sends: text, and a plan that points at your data.\nconst message: NormalizedMessageInput = ${code({ id: scenario.messageId, status: "complete", parts })};` : `// What the model says.\nconst message = ${JSON.stringify(text)};`,
    ...(actions.length ? [`// The only actions an answer may call. Anything else is refused.\nconst actions: Record<string, HostAction> = {\n${actions.map((a) => `  ${a}: { confirm: "Are you sure?", handler: async (payload) => console.log(payload) },`).join("\n")}\n};`] : []),
  ];
  const shown = `<ParergonMessage ${props} />`;
  return `import { ${names.join(", ")} } from "@parergon/react";
${brand ? `import { brands } from "@parergon/react/brand";\n` : ""}${used.imports}import "@parergon/react/styles.css";
${used.styles}${used.made}
${blocks.join("\n\n")}

export const Answer = () => (
${provider ? `  <ParergonProvider${provider}>\n    ${shown}\n  </ParergonProvider>` : `  ${shown}`}
);
`;
}

export function exportScenario(kind: ExportKind, scenario: Scenario, diagnostics: readonly Diagnostic[], actions: readonly string[], brand?: string): string {
  if (kind === "jsonl") return scenario.events.map((e) => JSON.stringify(e)).join("\n") + "\n";
  // A recorded stream, or tool results, are only what they are when replayed.
  if (kind === "react" && !scenario.recorded && scenario.tools.length === 0 && !scenario.error) return smallest(scenario, actions, brand);
  const events = JSON.stringify(scenario.events, null, 2);
  const policy = actions.length ? `, policy: { actions: ${JSON.stringify(actions)} }` : "";
  const used = catalogFor(scenario);
  if (kind === "vitest") {
    const codes = JSON.stringify(diagnostics.map((d) => d.code));
    return `import { createEngineStore } from "@parergon/core";
import { defaultCatalog, registryFromCatalog } from "@parergon/react";
${used.imports}import { expect, test } from "vitest";
${used.made}
const events = ${events};

test("${scenario.messageId}: replays with the same decisions", () => {
  const store = createEngineStore({ registry: registryFromCatalog(${used.name})${policy} });
  const { diagnostics } = store.dispatch(events);
  expect(diagnostics.map((d) => d.code)).toEqual(${codes});
  expect(store.getMessage(${JSON.stringify(scenario.messageId)})?.status).toBe(${JSON.stringify(scenario.events.at(-1)?.type === "message.end" ? (scenario.events.at(-1) as { status?: string }).status ?? "complete" : "streaming")});
});
`;
  }
  const props = [`store={store}`, `messageId=${JSON.stringify(scenario.messageId)}`];
  if (scenario.mode !== "auto") props.push(`mode="${scenario.mode}"`);
  if (scenario.descriptors?.length) props.push(`descriptors={descriptors}`);
  const imports = ["createEngineStore", "defaultCatalog", "ParergonMessage", "ParergonProvider", "registryFromCatalog", ...(scenario.descriptors?.length ? ["type DataDescriptor"] : []), ...(actions.length ? ["type HostAction"] : []), "type StreamEvent"].sort((a, b) => a.replace("type ", "").localeCompare(b.replace("type ", "")));
  const provider = [...(used.made ? [" registry={catalog}"] : []), ...(brand ? [` brand={brands.${brand}}`] : []), ...(actions.length ? [" actions={actions}"] : [])].join("");
  const handlers = actions.map((a) => `  ${JSON.stringify(a)}: {\n    confirm: "Are you sure?",\n    handler: async (payload) => {\n      console.log(${JSON.stringify(a)}, payload); // Call your API here.\n    },\n  },`).join("\n");
  return `import { ${imports.join(", ")} } from "@parergon/react";
${brand ? `import { brands } from "@parergon/react/brand";\n` : ""}${used.imports}import "@parergon/react/styles.css";
${used.styles}${used.made}${scenario.descriptors?.length ? `\nconst descriptors: DataDescriptor[] = ${JSON.stringify(scenario.descriptors, null, 2)};\n` : ""}${actions.length ? `\n// The only actions an answer may call. Anything else is refused.\nconst actions: Record<string, HostAction> = {\n${handlers}\n};\n` : ""}
const store = createEngineStore({ registry: registryFromCatalog(${used.name})${policy} });

// A recorded answer. In your app, dispatch each event as your transport delivers it.
const events: StreamEvent[] = ${events};
store.dispatch(events);

export function Answer() {
  return (
    <ParergonProvider${provider}>
      <ParergonMessage ${props.join(" ")} />
    </ParergonProvider>
  );
}
`;
}
