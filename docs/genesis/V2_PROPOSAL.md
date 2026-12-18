# Parergon v2: the proposal, and what we decided

**Status: proposed, not approved.** The PRD is unchanged. This records a v2 requirements document and an architecture review of it, decides what to build first, and says what was deferred or rejected and why. Each item that gets built gets its own PRD change proposal (PC-15 is the first).

## Where it came from

Two documents arrived on 18 Dec 2026:

1. **The v2 requirements.** Angular beside React, a Worker-backed core, artifact-first streaming with reserved places and durable sessions, SVG plus Canvas/WebGL/WebGPU charts, columnar tables over Arrow, Brush-to-Ask, a canvas drawer and artifact dock, a Rust/WASM Markdown parser, 120 fps motion, and decision primitives (simulator, variance waterfall, gated actions, ghost-delta replay).
2. **A review of it.** It finds a sound direction, and an architecture chosen before the need for it was shown. It treats the performance figures as promises, not engineering contracts. Two technical errors stand: a `WeakMap` cannot be keyed by string ids, and `SharedArrayBuffer` needs cross-origin isolation. The streaming protocol is missing its lifecycle, idempotency and attempt semantics. The chart adapter contract has no update lifecycle. It proposes a dependency order: artifacts and protocol, then visualization, then the analytical workspace, then other frameworks, then decision systems.

We adopt the review's order. It also agrees with the genesis brief, which says not to bring in Rust, WebAssembly, Workers or Arrow "merely to make the architecture look advanced".

## Decisions

| Proposal | Decision | Why |
|---|---|---|
| Artifact reservation and hydration, prose anchors, step attempts, reset, incomplete runs, snapshots and resume | **Built now** (ADR-039, PC-15) | Everything after this depends on it, and it needs no new technology |
| Typed artifact mode | **Built now**, as contracts compiled into ordinary surfaces | One representation inside. A fourth renderer would mean four places to fix one bug |
| A stateful edge runtime (Durable Objects) | **Deferred** | That is a deployment choice. The protocol is now resumable over any transport, so it can come later |
| Normalized chart spec, adapter lifecycle, stable series ids, one Canvas engine | **Built** (P1, ADR-040, PC-16) | Needs the artifact contract first. The adapter gets `update`, stable ids, and a stated coordinate system |
| Normalization that guesses meaning from numbers | **Rejected** | A large integer may be a timestamp, an id or a budget. Meaning comes from declared semantic types |
| Three chart engines at once, WebGPU, a 1M-point guarantee | **Rejected for now** | Each engine is another integration to test. A canvas cannot be read by assistive technology without a text alternative, and a downsampled line must say it is an approximation |
| Dual-axis charts as a suggested form | **Rejected** | Two scales suggest a relationship that may not exist. Explicit only, with warnings |
| Columnar tables, virtualized grid, Brush-to-Ask, drawer and dock | **Started** (P2, ADR-041, PC-17): tables, grid and Brush-to-Ask built; drawer and dock not yet | Worth it. The Arrow threshold comes from benchmarks, not a row count. A numeric string is converted only when its declared type allows it |
| Angular | **Later** (P3) | Its own package, with a tested version policy. Signal inputs are production-ready from Angular 19 |
| A Rust/WASM Markdown parser, a full Rust core | **Deferred** | No measured bottleneck. A TypeScript Worker gets benchmarked first |
| 120 fps and 0.00 CLS as requirements | **Rejected as worded** | They depend on the hardware. They become budgets for named workloads: p95 interaction latency, long tasks, and CLS over a recorded reserved-to-hydrated sequence |
| Simulator, variance waterfall, gated actions, replay | **Separate track** (P4) | Each needs its own contract: curve domains and uncertainty, an attribution method that adds up, and a two-phase execute with plan ids, expiry, revalidation and idempotency keys |

## What P0 delivers, and how it is checked

`@parergon/core/runs` and `@parergon/react/runs` are separate entry points. Neither adds a byte to the 45 KB first load.

**Events:**
- `run.start`
- `artifact.reserved`, with a layout giving the minimum height and optional aspect ratio
- `artifact.hydrated`, with a rising revision, a surface, host data and lineage
- `artifact.failed`
- `step.attempt`, where every attempt is kept
- `run.reset`
- `run.end`, with the status complete, incomplete, error or cancelled

**Invariants R1–R8**, from the header of `packages/core/src/runs/index.ts`:
- **R1:** events apply in sequence order whatever order they arrive in, and duplicates change nothing. Tested with property tests.
- **R2:** nothing applies after the end.
- **R3:** an artifact only moves forward, and a held place never waits forever.
- **R4:** a hydrated artifact whose figure the plan typed itself is refused, not drawn.
- **R5:** a step that failed and then succeeded is shown as recovered, not as clean.
- **R6:** a reset forgets the turn it discarded.
- **R7:** a snapshot rebuilds exactly, and resuming from one ends where a full replay ends. Tested with property tests.
- **R8:** a snapshot that comes back is checked again.

**React:** a held place at its final size. The work shows while it runs, then folds into one line ("1 source, 6 rows, 1.2 s") that keeps any retry. Each artifact appears where the prose anchors it, with its lineage under it. A part that never arrived, failed or was refused says so in words.

**Not measured yet:** CLS across a real reserved-to-hydrated sequence in a browser, and behaviour with a real model and a real backend.

## Afterwards: how it feels

A later discussion asked how the same SDK suits both a plain chatbot and an expressive workspace. The answer adopted: Parergon owns what a transition means, and the host owns how it feels (ADR-042, PC-18). Quiet is the default and must still look designed. Reduced motion means instant. Morphs wait for stable datum ids. The first transitions are the ones every chat has: tool steps, a held place filling in, and sources opening. Streaming to settled is now built; the coordinator and datum ids are decided in ADR-042 and wait to be built.
