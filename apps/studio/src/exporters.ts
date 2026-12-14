/** Portable reproductions of a scenario: React usage, a JSONL event log and a Vitest test. */
import type { Diagnostic } from "@parergon/core";
import type { Scenario } from "./trace.js";

export type ExportKind = "react" | "jsonl" | "vitest";

export function exportScenario(kind: ExportKind, scenario: Scenario, diagnostics: readonly Diagnostic[], actions: readonly string[]): string {
  if (kind === "jsonl") return scenario.events.map((e) => JSON.stringify(e)).join("\n") + "\n";
  const events = JSON.stringify(scenario.events, null, 2);
  const policy = actions.length ? `, policy: { actions: ${JSON.stringify(actions)} }` : "";
  if (kind === "vitest") {
    const codes = JSON.stringify(diagnostics.map((d) => d.code));
    return `import { createEngineStore } from "@parergon/core";
import { defaultCatalog, registryFromCatalog } from "@parergon/react";
import { expect, test } from "vitest";

const events = ${events};

test("${scenario.messageId}: replays with the same decisions", () => {
  const store = createEngineStore({ registry: registryFromCatalog(defaultCatalog)${policy} });
  const { diagnostics } = store.dispatch(events);
  expect(diagnostics.map((d) => d.code)).toEqual(${codes});
  expect(store.getMessage(${JSON.stringify(scenario.messageId)})?.status).toBe(${JSON.stringify(scenario.events.at(-1)?.type === "message.end" ? (scenario.events.at(-1) as { status?: string }).status ?? "complete" : "streaming")});
});
`;
  }
  const props = [`store={store}`, `messageId=${JSON.stringify(scenario.messageId)}`];
  if (scenario.mode !== "auto") props.push(`mode="${scenario.mode}"`);
  if (scenario.descriptors?.length) props.push(`descriptors={descriptors}`);
  return `import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog } from "@parergon/react";
import "@parergon/react/styles.css";
${scenario.descriptors?.length ? `\nconst descriptors = ${JSON.stringify(scenario.descriptors, null, 2)};\n` : ""}
const store = createEngineStore({ registry: registryFromCatalog(defaultCatalog)${policy} });

// Feed events from your transport as they arrive, e.g. transport.on("event", (e) => store.dispatch([e])).
store.dispatch(${events});

export function Answer() {
  return (
    <ParergonProvider${actions.length ? " actions={actions}" : ""}>
      <ParergonMessage ${props.join(" ")} />
    </ParergonProvider>
  );
}
`;
}
