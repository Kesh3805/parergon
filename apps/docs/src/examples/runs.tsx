import { defaultCatalog, ParergonProvider, registryFromCatalog } from "@parergon/react";
import { compileArtifact, createRunStore, ParergonRun, useRun, type RunEvent } from "@parergon/react/runs";
import { useEffect, useMemo, useState } from "react";

const registry = registryFromCatalog(defaultCatalog);
const from = { v: 1, runId: "r1" } as const;

// A typed artifact becomes an ordinary plan, checked like any other.
const total = compileArtifact("total", { kind: "metric", label: "Half-year revenue", path: "/total", unit: "USD" });
const trend = compileArtifact("trend", { kind: "series", title: "Revenue by month", chart: "line", path: "/months", x: "month", y: ["revenue"], labels: ["Revenue"], unit: "USD" });
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((month, i) => ({ month, revenue: [398000, 421000, 446000, 471000, 489000, 522000][i]! }));

const events: RunEvent[] = [
  { ...from, seq: 0, type: "run.start" },
  // Each place is held at the size it will have, so nothing below it moves when it fills.
  { ...from, seq: 1, type: "artifact.reserved", artifactId: "total", kind: "figure", title: "Half-year revenue", layout: { minHeight: 132 } },
  { ...from, seq: 2, type: "artifact.reserved", artifactId: "trend", kind: "chart", title: "Revenue by month", layout: { minHeight: 300 } },
  { ...from, seq: 3, type: "step.attempt", stepId: "read", attempt: 1, label: "Read the ledger", status: "running" },
  // The first try fails and the second works: the step is shown as recovered, not as clean.
  { ...from, seq: 4, type: "step.attempt", stepId: "read", attempt: 1, status: "failed" },
  { ...from, seq: 5, type: "step.attempt", stepId: "read", attempt: 2, status: "running" },
  { ...from, seq: 6, type: "step.attempt", stepId: "read", attempt: 2, status: "done", meta: { rows: 6, durationMs: 1400, source: "Finance warehouse" } },
  { ...from, seq: 7, type: "artifact.hydrated", artifactId: "total", revision: 1, surface: total, data: { total: 2747000 }, lineage: { source: "Finance warehouse", asOf: "2026-06-30", rowCount: 6 } },
  { ...from, seq: 8, type: "artifact.hydrated", artifactId: "trend", revision: 1, surface: trend, data: { months }, lineage: { source: "Finance warehouse", asOf: "2026-06-30", rowCount: 6 } },
  { ...from, seq: 9, type: "run.end", status: "complete" },
];
const prose = "Revenue rose in every month of the half. [[artifact:total]] June was the strongest month. [[artifact:trend]]";

export default function Runs() {
  const [round, setRound] = useState(0);
  const store = useMemo(() => createRunStore({ registry }), [round]);
  const run = useRun(store);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    setShown(0);
    let i = 0;
    const timer = setInterval(() => {
      if (i < events.length) store.push(events[i++]!);
      setShown((n) => Math.min(prose.length, n + 9));
      if (i >= events.length) clearInterval(timer);
    }, 420);
    return () => clearInterval(timer);
  }, [store]);
  const done = run !== undefined && run.status !== "live";
  return (
    <ParergonProvider registry={defaultCatalog}>
      <ParergonRun run={run} text={done ? prose : prose.slice(0, shown)} streaming={!done} />
      <p>
        <button type="button" className="replay" onClick={() => setRound((r) => r + 1)}>
          Run it again
        </button>
      </p>
    </ParergonProvider>
  );
}
