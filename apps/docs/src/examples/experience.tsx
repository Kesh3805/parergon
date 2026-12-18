import { defaultCatalog, ParergonProvider, registryFromCatalog } from "@parergon/react";
import { ParergonExperience, type Profile } from "@parergon/react/experience";
import { compileArtifact, createRunStore, ParergonRun, useRun, type RunEvent } from "@parergon/react/runs";
import { useEffect, useMemo, useState } from "react";

const registry = registryFromCatalog(defaultCatalog);
const from = { v: 1, runId: "r1" } as const;
const total = compileArtifact("total", { kind: "metric", label: "Half-year revenue", path: "/total", unit: "USD" });
const events: RunEvent[] = [
  { ...from, seq: 0, type: "run.start" },
  { ...from, seq: 1, type: "artifact.reserved", artifactId: "total", kind: "figure", title: "Half-year revenue", layout: { minHeight: 132 } },
  { ...from, seq: 2, type: "step.attempt", stepId: "find", attempt: 1, label: "Find the ledger", status: "running" },
  { ...from, seq: 3, type: "step.attempt", stepId: "find", attempt: 1, status: "done", meta: { durationMs: 300 } },
  { ...from, seq: 4, type: "step.attempt", stepId: "read", attempt: 1, label: "Read six months", status: "running" },
  { ...from, seq: 5, type: "step.attempt", stepId: "read", attempt: 1, status: "failed" },
  { ...from, seq: 6, type: "step.attempt", stepId: "read", attempt: 2, status: "running" },
  { ...from, seq: 7, type: "step.attempt", stepId: "read", attempt: 2, status: "done", meta: { rows: 6, durationMs: 900, source: "Finance warehouse" } },
  { ...from, seq: 8, type: "artifact.hydrated", artifactId: "total", revision: 1, surface: total, data: { total: 2747000 }, lineage: { source: "Finance warehouse", asOf: "2026-06-30", rowCount: 6 } },
  { ...from, seq: 9, type: "run.end", status: "complete" },
];
const PROFILES: Profile[] = ["quiet", "balanced", "expressive"];

export default function Experience() {
  const [profile, setProfile] = useState<Profile>("quiet");
  const [round, setRound] = useState(0);
  const store = useMemo(() => createRunStore({ registry }), [round, profile]);
  const run = useRun(store);
  useEffect(() => {
    let i = 0;
    const timer = setInterval(() => {
      store.push(events[i++]!);
      if (i >= events.length) clearInterval(timer);
    }, 450);
    return () => clearInterval(timer);
  }, [store]);
  return (
    <ParergonProvider registry={defaultCatalog}>
      <div className="choose" role="group" aria-label="Profile">
        {PROFILES.map((p) => (
          <button key={p} type="button" aria-pressed={p === profile} onClick={() => setProfile(p)}>
            {p[0]!.toUpperCase() + p.slice(1)}
          </button>
        ))}
      </div>
      {/* The same answer, the same events; only how it moves changes. */}
      <ParergonExperience profile={profile}>
        <ParergonRun run={run} text="Revenue rose in every month of the half. [[artifact:total]]" />
      </ParergonExperience>
      <p>
        <button type="button" className="replay" onClick={() => setRound((r) => r + 1)}>
          Run it again
        </button>
      </p>
    </ParergonProvider>
  );
}
