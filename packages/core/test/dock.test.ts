/** The dock: pinned copies keep identity and lineage, say how fresh they are, and are rechecked. */
import { describe, expect, it } from "vitest";
import { registry } from "./helpers.js";
import { emptyDock, freshness, hydrateDock, MAX_PINS, pinArtifact, serializeDock, unpin, type Artifact } from "../src/runs/index.js";

const surface = (id: string) => ({ id, revision: 0, rootId: "root", nodes: { root: { id: "root", type: "Text", props: { text: "Hello" } } } });
const art = (id: string, revision: number, more: Partial<Artifact> = {}): Artifact => ({ id, state: "hydrated", kind: "chart", title: "Revenue", revision, surface: surface(id) as never, data: { n: revision }, lineage: { source: "Warehouse", asOf: "2026-12-01" }, ...more });
const at = "2026-12-21T10:00:00Z";

describe("pins", () => {
  it("keeps identity, revision and lineage, and replaces its own copy in place", () => {
    let d = pinArtifact(emptyDock(), "run1", art("a", 1), at);
    d = pinArtifact(d, "run1", art("b", 1), at);
    d = pinArtifact(d, "run1", art("a", 3), at);
    expect(d.pins.map((p) => [p.key, p.revision])).toEqual([["run1/a", 3], ["run1/b", 1]]);
    expect(d.pins[0]!.lineage).toEqual({ source: "Warehouse", asOf: "2026-12-01" });
    expect(unpin(d, "run1/a").pins.map((p) => p.key)).toEqual(["run1/b"]);
  });
  it("pins only what has arrived, and keeps at most MAX_PINS", () => {
    expect(pinArtifact(emptyDock(), "r", { id: "x", state: "reserved" }, at).pins).toHaveLength(0);
    let d = emptyDock();
    for (let i = 0; i < MAX_PINS + 3; i++) d = pinArtifact(d, "r", art(`a${i}`, 1), at);
    expect(d.pins).toHaveLength(MAX_PINS);
    expect(d.pins[0]!.artifactId).toBe("a3");
  });
  it("says whether a pin is current, a snapshot of an earlier revision, or historical", () => {
    const pin = pinArtifact(emptyDock(), "r", art("a", 2), at).pins[0]!;
    expect(freshness(pin, art("a", 2))).toEqual({ kind: "current" });
    expect(freshness(pin, art("a", 4))).toEqual({ kind: "stale", latest: 4 });
    expect(freshness(pin, undefined)).toEqual({ kind: "historical" });
  });
});

describe("dock snapshots", () => {
  it("come back whole", () => {
    const d = pinArtifact(pinArtifact(emptyDock(), "r", art("a", 1), at), "r", art("b", 2), at);
    const back = hydrateDock(JSON.parse(JSON.stringify(serializeDock(d))));
    expect(back.diagnostics).toEqual([]);
    expect(back.dock).toEqual(d);
  });
  it("are untrusted: a forged key, a bad surface or a typed figure drops that pin and says so", () => {
    const d = serializeDock(pinArtifact(pinArtifact(emptyDock(), "r", art("a", 1), at), "r", art("b", 1), at));
    const forged = { ...d, pins: [{ ...d.pins[0]!, key: "other/a" }, d.pins[1]!] };
    const r = hydrateDock(forged);
    expect(r.dock.pins.map((p) => p.key)).toEqual(["r/b"]);
    expect(r.diagnostics.length).toBeGreaterThan(0);
    const typed = { ...d, pins: [{ ...d.pins[0]!, surface: { ...surface("a"), nodes: { root: { id: "root", type: "Kpi", props: { label: "Revenue", value: 1200 } } } } }] };
    // With the catalog known, a figure written into the plan instead of bound to data is refused.
    expect(hydrateDock(typed, { registry }).dock.pins).toHaveLength(0);
    expect(hydrateDock({ v: 9, pins: [] }).dock.pins).toHaveLength(0);
  });
});
