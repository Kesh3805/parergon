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
| PC-10 | §12 Studio | Allow the four Studio spaces (Examples, Playground, Catalog, Diagnostics) to be two: a Chat space (Examples as suggested questions, Playground as the chat with Source and the timeline, Diagnostics as the Issues tab plus the inspector) and a Catalog space. The requirement for each space's capability stays. | One playhead per answer drives every devtools view, so splitting them into separate spaces would separate the editor from the trace it explains. The Catalog space is built: every default component with a live engine-rendered example, its props and its contract. |
| PC-11 | §7 | Add `TextField` to the catalogue (31 components). It has no password kind. | A2UI inputs need typed text, and no component accepted it. Built; the PRD text is unchanged. |
| PC-12 | §7 | Add optional `goodWhen: "up" \| "down"` to `Kpi`, and show a change in a neutral colour without it. | A rising cost is not good news, and the renderer cannot know that. Built; the PRD text is unchanged. |
| PC-13 | §8 | Read `descriptors` in every mode, not only automatic: their `provenance` shows as a source line under the figures bound to them. | A reader should see where a figure comes from whoever chose the layout. The host declares it and the model cannot. Built; the PRD text is unchanged. |
| PC-14 | §7 | Add `Segmented`, `Switch`, `Stepper`, `Choices`, `Ranking`, `Gauge` and `Steps` to the catalogue (38 components). | Answers needed controls that respond at once and figures that move when the data does. Built; the PRD text is unchanged. |
| PC-15 | §10 | Add runs beside the message stream: `artifact.reserved`, `artifact.hydrated`, `artifact.failed`, `step.attempt`, `run.reset`, `run.end`, with snapshots and resume, and `[[artifact:<id>]]` anchors in prose (ADR-039, V2_PROPOSAL.md). | Artifacts appeared late and apart from the prose that introduced them; a retried step either hid its failure or showed a false one; a reload replayed every event. Built as separate entries; the PRD text is unchanged. |
| PC-16 | §7 | Add normalized charts beside the catalog: declared field types, one unit per chart, LTTB thinning that says so, SVG and Canvas painters behind one adapter, a table and keyboard reading for every chart (ADR-040). | Charts guessed meaning from values, could not draw long series, and had no shared highlight. Built as separate entries; the PRD text is unchanged. |
| PC-17 | §7 | Add the workspace: column tables read by declared type, a grid that shows a window of up to a million rows, and Brush-to-Ask that sends a selection's shape, and figures only when the host chooses (ADR-041). | A large result could not be scrolled, sorted or questioned. Built as separate entries; the PRD text is unchanged. |
| PC-18 | §8 | Add an experience layer: profiles, density and a motion policy per part of the app, with transitions named by event and recipes checked as data; the reader's reduced-motion setting always wins (ADR-042). | One motion for every host made answers feel out of place in plain chats or flat in workspaces. Built as a separate entry; the PRD text is unchanged. |
