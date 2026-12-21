import { defaultCatalog, ParergonProvider, registryFromCatalog } from "@parergon/react";
import { compileArtifact, createRunStore, ParergonRun, ParergonWorkspace, useRun, type RunEvent } from "@parergon/react/runs";
import { useMemo, useRef } from "react";

const registry = registryFromCatalog(defaultCatalog);
const from = { v: 1, runId: "q3" } as const;
const total = compileArtifact("total", { kind: "metric", label: "Quarter revenue", path: "/total", unit: "USD" });
const trend = compileArtifact("trend", { kind: "series", title: "Revenue by month", chart: "bar", path: "/months", x: "month", y: ["revenue"], labels: ["Revenue"], unit: "USD" });
const lineage = { source: "Finance warehouse", asOf: "2026-09-30", rowCount: 3, query: "select month, sum(amount) from orders where quarter = 'Q3' group by month" };

const start: RunEvent[] = [
  { ...from, seq: 0, type: "run.start" },
  { ...from, seq: 1, type: "artifact.reserved", artifactId: "total", kind: "figure", title: "Quarter revenue", layout: { minHeight: 132 } },
  { ...from, seq: 2, type: "artifact.reserved", artifactId: "trend", kind: "chart", title: "Revenue by month", layout: { minHeight: 300 } },
  { ...from, seq: 3, type: "artifact.hydrated", artifactId: "total", revision: 1, surface: total, data: { total: 1384000 }, lineage },
  { ...from, seq: 4, type: "artifact.hydrated", artifactId: "trend", revision: 1, surface: trend, data: { months: [{ month: "Jul", revenue: 441000 }, { month: "Aug", revenue: 462000 }, { month: "Sep", revenue: 481000 }] }, lineage },
];
const prose = "The quarter closed at [[artifact:total]] Each month beat the one before. [[artifact:trend]]";

export default function Dock() {
  const store = useMemo(() => {
    const s = createRunStore({ registry });
    for (const e of start) s.push(e);
    return s;
  }, []);
  const run = useRun(store);
  const seq = useRef(5);
  // A late correction from the warehouse: a new revision of the same artifact.
  const revise = () => {
    const revision = (run?.artifacts.total?.revision ?? 1) + 1;
    store.push({ ...from, seq: seq.current++, type: "artifact.hydrated", artifactId: "total", revision, surface: total, data: { total: 1384000 + revision * 6500 }, lineage: { ...lineage, asOf: "2026-10-02" } });
  };
  return (
    <ParergonProvider registry={defaultCatalog}>
      <ParergonWorkspace>
        <ParergonRun run={run} text={prose} streaming={false} />
        <p>
          <button type="button" className="replay" onClick={revise}>
            A correction arrives
          </button>
        </p>
      </ParergonWorkspace>
    </ParergonProvider>
  );
}
