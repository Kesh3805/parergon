/** Portable reproductions of a scenario: React usage, a JSONL event log and a Vitest test. */
import { agentCatalog } from "@parergon/react/agents";
import { extraCatalog } from "@parergon/react/extras";
import { businessCatalog } from "@parergon/react/packs";
import type { Diagnostic } from "@parergon/core";
import type { Scenario } from "./trace.js";

export type ExportKind = "react" | "jsonl" | "vitest";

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

export function exportScenario(kind: ExportKind, scenario: Scenario, diagnostics: readonly Diagnostic[], actions: readonly string[], brand?: string): string {
  if (kind === "jsonl") return scenario.events.map((e) => JSON.stringify(e)).join("\n") + "\n";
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
