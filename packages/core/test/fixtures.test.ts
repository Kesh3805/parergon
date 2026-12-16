import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createEngineStore, replay, type Limits } from "../src/index.js";
import { policy, registry } from "./helpers.js";

const root = join(import.meta.dirname, "..", "fixtures");
const load = (dir: string) =>
  readdirSync(join(root, dir))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => [f, JSON.parse(readFileSync(join(root, dir, f), "utf8"))] as const);

describe("golden fixtures: valid streams", () => {
  for (const [file, fixture] of load("valid")) {
    it(`${file}: ${fixture.description}`, () => {
      const store = createEngineStore({ registry, policy, record: true });
      const result = store.dispatch(fixture.events);
      expect(result.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
      const message = store.getMessage(fixture.events[0].messageId)!;
      expect(message.status).toBe(fixture.expected.status);
      expect(message.parts.filter((p) => p.type === "text").map((p) => (p.type === "text" ? p.text : "")).join("")).toBe(fixture.expected.text);
      const surface = message.parts.find((p) => p.type === "surface")!;
      const frame = store.getFrame(message.id, surface.id)!;
      expect(frame.revision).toBe(fixture.expected.surfaceRevision);
      expect(frame.dataRevision).toBe(fixture.expected.dataRevision);
      for (const [nodeId, expected] of Object.entries(fixture.expected.frame as Record<string, { status: string; value: unknown }>)) {
        expect(frame.nodes[nodeId]?.status).toBe(expected.status);
        expect(frame.nodes[nodeId]?.props["value"] ?? null).toEqual(expected.value);
      }

      // Exact replay and arrival-order independence (S10).
      expect(replay(store.getLog(), { registry, policy }).getSnapshot()).toEqual(store.getSnapshot());
      const reversed = createEngineStore({ registry, policy });
      reversed.dispatch([...fixture.events].reverse());
      expect(reversed.getMessage(message.id)).toEqual(message);
    });
  }
});

describe("golden fixtures: invalid surfaces are rejected (PRD §14 Validation)", () => {
  for (const [file, fixture] of load("invalid")) {
    it(`${file}: ${fixture.description}`, () => {
      const limits = fixture.limits as Partial<Limits> | undefined;
      const store = createEngineStore({ registry, policy, ...(limits ? { limits } : {}) });
      const result = store.dispatch({ v: 1, type: "surface.snapshot", messageId: "x", streamId: "s", seq: 0, surface: fixture.surface });
      expect(result.diagnostics.map((d) => d.code)).toContain(fixture.expect);
      expect(store.getMessage("x")?.parts).toEqual([]);
    });
  }
});
