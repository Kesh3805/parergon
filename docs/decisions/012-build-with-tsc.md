# 12. Build with `tsc` until bundling is needed

Accepted

Phase 1 emits per-file ESM + `.d.ts` via `tsc -b`. Per-file ESM tree-shakes well in consumer bundlers. tsdown/Rolldown is adopted when CSS or lazy chunks require it (expected in Phase 2) and recorded then.
