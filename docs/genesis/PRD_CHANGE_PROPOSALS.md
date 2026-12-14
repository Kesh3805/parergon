# PRD change proposals

**Status: all approved by the product owner on 14 Dec 2026 and applied in PRD v1.1 (§18 Changelog).** PC-4 was applied as its second option (tool parts via snapshots in P0; `part.upsert` reserved for P1).

| ID | PRD section | Proposal | Rationale |
|---|---|---|---|
| PC-1 | §14 Core bundle | Report `@parergon/core` and `@parergon/react` (excluding lazy subpaths) against the 45 KB target; report `react/markdown` and `react/charts` separately. | unified + GFM + math + sanitize likely approaches the budget alone; keeping it in the core figure makes the target either unmeetable or meaningless. |
| PC-2 | §6 P15, §7 | State that **basic** Form, Checklist and Timeline are P0 (§7) and **advanced** variants (multi-step forms, validation rules, interactive timelines) are P15. | Same components listed at two priorities. |
| PC-3 | §5, §6 P14 | State that the AI SDK `UIMessage` → NormalizedMessage snapshot adapter is P0; streaming AI SDK and the A2UI/AG-UI adapters remain P1. | V1 input list vs P14 priority conflict. |
| PC-4 | §10 | Add `part.upsert` (tool/data parts) to the event list, or state that tool parts arrive only via snapshots in P0. | `ToolPart` exists with no event that produces it. |
| PC-5 | §10 | Add a `stream` sub-state (`live`, `buffering`, `resync-required`, `ended`) alongside `Message.status`. | Reconnect and interrupted states are required but unmodelled; keeps the three message statuses intact. |
| PC-6 | §8 | Add the Data Descriptor contract (genesis report §5.4) as the Automatic-mode input. | "Typed, app-provided data" is undefined. |
| PC-7 | §7, §10 | Standardise component naming as `Kpi` (PascalCase acronyms). | §7 says `KPI`, §10 says `Kpi`. |
| PC-9 | §10 | Allow `surface.patch` to carry `dataOps` applied atomically with node ops; add `dataRevision` to messages and optional `baseDataRevision` to `data.patch`. | Prevents torn data/surface frames (external review R3). |
| PC-8 | §14 | Define p95 event-to-commit at two points: reducer commit and React commit. | "Commit" is ambiguous. |

## Open proposals (not approved, not applied)

| ID | PRD section | Proposal | Rationale |
|---|---|---|---|
| PC-10 | §12 Studio | Allow the four Studio spaces (Examples, Playground, Catalog, Diagnostics) to be one workspace: Examples as a scenario picker, Playground as the editor, preview and timeline, Diagnostics as an Issues panel plus inspector, and Catalog as a panel. The requirement for each space's capability stays. | One playhead drives every view, so splitting them into separate spaces would separate the editor from the trace it explains. The Catalog panel is not built yet; this proposal does not waive it. |
