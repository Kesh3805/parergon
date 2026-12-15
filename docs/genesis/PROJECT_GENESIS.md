# PARERGON — Project Genesis Report

**Date:** 14 December 2026 · **Baseline:** `PARERGON_PRD.md` v1.0 (10 Dec 2026); PRD v1.1 (14 Dec 2026) applies the approved PC-1 to PC-9 · **Status:** Phase 0 complete, Phase 1 started

Labels used throughout: **[FACT]** verified from the repository, the PRD or primary documentation retrieved on 14 Dec 2026; **[ASSUMPTION]** believed true but unverified; **[PROPOSAL]** a recommendation that needs no PRD change; **[PRD-CHANGE]** a recommendation that would change the PRD and is recorded in [PRD_CHANGE_PROPOSALS.md](PRD_CHANGE_PROPOSALS.md), not applied.

Companion documents: [EXTERNAL_REVIEW.md](EXTERNAL_REVIEW.md) (external critique and dispositions) · [decisions.md](../decisions.md) (ADRs) · [TRACEABILITY.md](TRACEABILITY.md) · [THREAT_MODEL.md](THREAT_MODEL.md) · [PRD_CHANGE_PROPOSALS.md](PRD_CHANGE_PROPOSALS.md)

---

## 1. Product understanding

Parergon is a **message-level presentation engine** for chat applications. It sits between whatever produced an assistant message (any transport, any model) and the DOM, and decides *how* the information in that message is shown: plain Markdown, or a validated composition of components whose values are **bound to host-supplied data, never authored by a model**.

The three modes form an adoption ladder, and each rung must be useful alone:

| Mode | Input | Decision maker | Data source |
|---|---|---|---|
| Markdown | arbitrary (possibly partial) text | none | text only |
| Automatic | text + typed host data / tool results | deterministic rules | host data |
| Planned | declarative spec (from model or developer) | spec author, constrained by validator | host data |

The invariant that ties the product together: **the model may propose presentation; the engine validates and controls execution; the host owns trusted data and permissions.** The differentiator is not rendering components (json-render, A2UI and assistant-ui all do that). It is (a) *composition policy* — knowing when not to draw a chart — and (b) *drop-in, message-level adoption* inside an existing chat stack.

## 2. Repository findings

- **[FACT]** The working directory contained only `PARERGON_PRD.md`. There is no code, git repository, package manifest, CI, design assets or prior decisions, so nothing existing could be overwritten.
- **[FACT]** Toolchain on this machine: Node 24.19.0, npm 11.17.0, pnpm 10.15.0, corepack 0.35.0, git 2.49.0, Rust/cargo 1.99.0, Windows 11.
- **[FACT]** Current registry versions (14 Dec 2026): TypeScript 7.0.2 (the native Go compiler; it removes `moduleResolution: node`, `baseUrl`, `esModuleInterop` and `target: es5`), Vitest 5.1.2, fast-check 4.11.0, `@standard-schema/spec` 1.1.0, Zod 4.6.7, Valibot 1.6.0, React 19.3.1, tsdown 0.23.10.
- **Consequence:** greenfield. Conventions are set by this report and by ADR-001 to ADR-014.

## 3. PRD gaps and risks

Ranked by how much each threatens P0 delivery.

| # | Area | Finding | Severity | Resolution |
|---|---|---|---|---|
| G1 | Automatic mode | "Typed, app-provided data" is undefined. Automatic mode is the main differentiator, yet there is no contract for how the host declares the shape, units, time axes, roles or provenance of its data. | **High** | [PROPOSAL] A *Data Descriptor* contract (§5.4). Needed before Phase 3. |
| G2 | Bundle budget | Core ≤45 KB gzip, while P01 Markdown (unified/remark/rehype + GFM + math + sanitize) alone plausibly approaches that. The PRD excludes "optional heavy modules" but lists Markdown as P0 core behaviour. | **High** | [PRD-CHANGE] PC-1: measure Markdown separately as a lazy subpath; report both numbers. |
| G3 | Prop validation timing | P06 says invalid props are rejected *before commit*, but props containing bindings can only be checked after data resolves, and data may arrive later (`data.patch`) or be loading. | High | [PROPOSAL] ADR-008: two-phase validation. Structure, literals, bindings placement, URLs and budgets are checked at commit; resolved props are checked at render and degrade to fallback with a diagnostic. |
| G4 | Value states | The PRD requires distinguishing zero/null/missing/suppressed/loading but gives no mechanism to express *loading* or *suppressed* in host data. | High | [PROPOSAL] Data annotations keyed by JSON Pointer (ADR-009). Implemented in Phase 1. |
| G5 | Lifecycle | `Message.status` has three states, but §10 requires reconnect and interrupted-stream states. | Medium | [PROPOSAL] A separate `stream` sub-state (`live`, `buffering`, `resync-required`, `ended`) keeps the PRD's three message statuses intact. |
| G6 | Immutability | "Completed blocks become immutable unless host explicitly revises them": "block" and the revise API are undefined. | Medium | [PROPOSAL] After `message.end`, stream mutations are rejected. `store.revise()` is a host-only API (ADR-011). |
| G7 | Tree shape | The surface graph rules don't say whether a node may have multiple parents (DAG) or whether orphans are allowed. | Medium | [PROPOSAL] Strict tree; orphans garbage-collected with a warning. Stable per-node state requires a unique path. |
| G8 | State compatibility | "Component version preserves compatible local state" has no compatibility rule. | Medium | [PROPOSAL] State key = `messageId/surfaceId/nodeId/type@stateVersion`. Bumping `stateVersion` resets state. Phase 4. |
| G9 | Operators | The "allowlisted operator set e.g. select/filter/sum" has no grammar, but flagship #1 (period filter) depends on it. | Medium | [PROPOSAL] A typed, non-Turing-complete pipeline over bound arrays. Design in Phase 4; it never evaluates strings. |
| G10 | Scope duplication | Form, Checklist and Timeline are in the P0 catalogue (§7) and also in P15 (P1). The AI SDK adapter subset is a V1 input (§5), but adapters are P14 (P1). | Low | [PRD-CHANGE] PC-2, PC-3: clarify. |
| G11 | Naming | `Kpi` (§10 example) vs `KPI` (§7). | Low | [PROPOSAL] PascalCase acronyms as words: `Kpi`. |
| G12 | Events | `ToolPart` exists in the model, but no stream event creates or updates one. | Low | [PROPOSAL] Tool parts enter via normalized snapshots and adapters in P0. `part.upsert` is a candidate protocol addition (PC-4). |
| G13 | Duplicates | "Duplicate ignored if payload matches" requires keeping past payloads, which the PRD doesn't bound. | Low | [PROPOSAL] Bounded fingerprint window (ADR-010). |
| G14 | Metrics | A p95 under 50 ms "event-to-commit" target needs a defined measuring point (reducer commit, React commit or paint). | Low | [PROPOSAL] Measure both reducer commit and React commit (Profiler). Report separately. |
| G15 | Deps | Radix, Recharts and Mermaid together exceed most chat apps' budgets. Recharts pulls d3 submodules. | Medium | Lazy subpaths. Recharts is re-evaluated against a small first-party SVG chart set in Phase 3 (ADR-013, deferred). |

**Hidden complexity worth naming early:** (1) streaming Markdown re-parse cost is O(n²) over a long message unless completed blocks are memoised. (2) Focus retention across re-renders needs stable keys *and* no remounting of boundary wrappers. (3) "Exact fixture replay" forbids `Date.now()`, random IDs and iteration-order dependence anywhere in the reducer.

## 4. Competitive landscape (technical)

Verified against primary documentation via Context7 on 14 Dec 2026.

| System | What it actually is | Reuse / adapt / exclude |
|---|---|---|
| **A2UI** (v0.9.x, v1.0) | JSONL server→client messages: `createSurface`, `updateComponents` (a **flat adjacency list**; one component has `id:"root"`; components with an existing id replace it), `updateDataModel` (JSON Pointer `path` + `value`; omitting `value` deletes), `deleteSurface`. Bindings are `{"path":...}` in v0.9 and `{"@path":...}` in v1.0. Catalogs are identified by `catalogId` URL. | **Adapt.** Parergon's surface model mirrors the flat adjacency list and JSON Pointer bindings so the P14 adapter is a near-isomorphism. A2UI has no revision numbers or sequence semantics; Parergon adds those. A2UI's `ChildList` template form (data-driven children) is deferred. |
| **AG-UI** (1.0) | 31 event types in 8 families: `TEXT_MESSAGE_START/CONTENT/END/CHUNK`, `TOOL_CALL_*`, `STATE_SNAPSHOT`, `STATE_DELTA` (RFC 6902), `ACTIVITY_*`, `RUN_*`, `CUSTOM`, … | **Adapt** at the adapter layer. `TEXT_MESSAGE_CONTENT` maps to `text.delta`. `STATE_DELTA` maps to `data.patch`. Parergon surfaces travel in `CUSTOM` or `ACTIVITY_*`. AG-UI events carry no per-stream sequence number, so the adapter assigns one. |
| **Vercel AI SDK** (UIMessage) | `parts[]` of `text` (`state: streaming/done`), `tool-${name}` with states `input-streaming → input-available → (approval-requested → approval-responded) → output-available/output-error`, `dynamic-tool`, `data-*`. | **Adapt.** The P0 adapter maps `UIMessage` to a NormalizedMessage *snapshot* (not events). `output-available` tool outputs become trusted data candidates only when the host opts in per tool name. |
| **json-render** | Flat spec `{root, elements}`, catalog via `defineCatalog` with **Zod** prop schemas, `$state` JSON Pointer bindings, streaming as RFC 6902 JSONL patches, visibility/watch expressions. | **Learn from it, don't depend on it.** Its catalog ergonomics are good. Parergon accepts any Standard Schema (Zod, Valibot, ArkType) instead of coupling to Zod. json-render has no composition policy and no revision semantics. |
| **assistant-ui** | Full chat primitives and runtimes. `MessagePrimitive.Parts` with `components.tools.by_name`, `data.by_name` and `Fallback`. | **Coexist.** Parergon should be pluggable *as* an assistant-ui part renderer: `<ParergonMessage>` inside `MessagePrimitive.Parts`. This is an integration demo, not a dependency. |
| **CopilotKit** | Agent↔app state, built on AG-UI. | Covered by the AG-UI adapter. |
| **Markdown libs** | unified/remark/rehype (AST-based, plugin ecosystem), markdown-it, marked. | **Reuse** unified for correctness (GFM, math, sanitize). Lazy-loaded (G2). |

**Positioning conclusion [PROPOSAL]:** Parergon should not compete on protocol. Its internal representation (PPP) is a *superset in semantics* (revisions, sequencing, value states, budgets, provenance) that adapters project A2UI, AG-UI and AI SDK onto. Interop fixtures prove it.

## 5. Proposed architecture

### 5.1 Layering

The 9-layer direction in the brief is right in *responsibility*, but publishing it as 9 packages is premature. Boundaries are enforced by **module boundaries and subpath exports first**, then split into packages only when a release forces it, as PRD §9 also says.

```mermaid
flowchart LR
  subgraph core["@parergon/core (zero runtime deps, no DOM, no React)"]
    protocol["/protocol — types, guards, limits"]
    bindings["/bindings — RFC 6901, value states"]
    validate["/validate — graph, policy, budgets"]
    stream["/stream — reducer, store, replay"]
    registry["/registry — component definitions"]
    compose["/compose — manifest, intents, patterns (Phase 3)"]
  end
  react["@parergon/react (peer: react 18/19)"] --> core
  catalog["@parergon/react/catalog (subpath)"] --> react
  md["@parergon/react/markdown (lazy subpath)"] --> react
  charts["@parergon/react/charts (lazy subpath)"] --> react
  adapters["@parergon/core/adapters/* (subpaths)"] --> protocol
  planner["@parergon/planner (server-only, P1)"] --> core
```

| Brief layer | Where it lives | Why |
|---|---|---|
| L1 Protocol | `core/protocol` subpath | Types and guards cost ~0 bytes. A separate package adds release overhead with no consumer that wants protocol *without* the engine yet. Splits out when a non-JS implementation or a planner needs it standalone. |
| L2 Core + L3 Runtime | `core` | "Runtime orchestration" vs "engine" has no consumer-visible seam. Merged, with reducer (pure) and store (stateful) as separate modules. |
| L4 Rendering | `@parergon/react` | The first renderer. Core exposes a renderer-neutral `Snapshot` + `subscribe`. |
| L5 Catalog | `react/catalog` subpath | Ships styled defaults. Definitions (schema, a11y contract, fallback) live in core-compatible form so another renderer can reuse them. |
| L6 Specialized | lazy subpaths | Bundle budget. |
| L7 Adapters | `core/adapters/*` | Pure functions over plain data, so no dependency on the vendor SDK at runtime (types only). |
| L8 Rust/WASM | **deferred** | No measured bottleneck (§14). |
| L9 Planner | separate package, P1 | Server-only, must never enter a browser bundle. |

### 5.2 Data flow and the commit pipeline

```
event ─▶ envelope check ─▶ sequencer (dedupe / buffer / gap) ─▶ apply to draft
       ─▶ structural validation ─▶ policy validation ─▶ budget check
       ─▶ COMMIT (new immutable snapshot, revision+1)  |  REJECT (diagnostic, state unchanged)
snapshot ─▶ binding resolution (per node, memoised by data identity) ─▶ renderer
```

The reducer is a **pure function** `(state, event, ctx) → { state, diagnostics }`. It uses no clocks, randomness or I/O. Determinism and exact replay fall out of this rather than being bolted on.

### 5.3 Why these shapes (key alternatives considered)

- **Flat node map vs nested tree.** A flat map (A2UI, json-render, PRD) makes patches O(1) per node, keeps identity stable under reordering, and makes cycles detectable. Nested JSON forces whole-subtree replacement and loses identity.
- **Node-level ops vs RFC 6902 for surfaces.** json-render streams specs as raw JSON Patch. Parergon uses typed node ops (`upsert`, `remove`, `setRoot`) for surfaces, because each op maps to a validatable graph change and to a state-release decision. RFC 6902 is kept for **data** (`data.patch`), where it is the interop standard (AG-UI `STATE_DELTA`).
- **Custom store + `useSyncExternalStore` vs Redux/Zustand/signals.** The store needs revision checks and atomic multi-part commits. That is ~150 lines, and a library would add bytes and not remove complexity. Signals were rejected because snapshots must be immutable values for replay and diffing.
- **Standard Schema vs Zod-in-core.** See ADR-004. Core stays at zero runtime deps while catalog authors keep their validator of choice.

### 5.4 Automatic-mode input contract (resolves G1) [PROPOSAL, Phase 3]

The host supplies data **plus a descriptor**. Shape inference from values alone is permitted only for unambiguous cases.

```ts
type DataDescriptor = {
  path: string;                       // JSON Pointer into message data
  kind: "metric" | "series" | "table" | "record" | "list";
  label?: string; unit?: string;      // e.g. "USD", "%", "ms"
  role?: "answer" | "evidence";
  time?: { field: string; grain: "day" | "week" | "month" | "quarter" | "year" };
  dimensions?: string[]; measures?: string[];
  factId?: string; provenance?: { source: string; asOf?: string };
};
```

Intent rules then run over descriptors, not prose, which satisfies "do not infer factual KPI values from ambiguous prose" by construction.

## 6. Final recommended technology stack

The smallest stack that delivers the architecture. Full matrix in [decisions.md](../decisions.md#technology-decision-matrix).

| Area | Decision | Phase | Rejected / deferred and why |
|---|---|---|---|
| Language | TypeScript 7 (strict, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`) | 1 | — |
| Workspace | pnpm 10 workspaces | 1 | Turborepo deferred: 2–3 packages don't need a task graph cache. |
| Library build | `tsc` emit (ESM + `.d.ts`) | 1 | tsdown/Rolldown: adopt when a package needs bundling (CSS, lazy chunks), likely Phase 2. Vite is for apps (Studio), not libraries. |
| Protocol validation | Hand-written guards in core | 1 | Zod in core: +KBs on every consumer for a fixed internal schema. |
| Catalog prop schemas | **Standard Schema** interface (sync only) | 1 | Locking to Zod or Valibot. JSON Schema export is a later adapter for planners. |
| State | Custom immutable store + `useSyncExternalStore` | 1–2 | Redux/Zustand/Jotai/signals (§5.3) |
| Tests | Vitest 5 + fast-check 4 | 1 | — |
| Markdown | unified + remark-gfm + remark-math + rehype-sanitize → hast → React (no `dangerouslySetInnerHTML`) | 2 | markdown-it/marked emit HTML strings and need sanitising and `innerHTML`. |
| Math | KaTeX (lazy) | 2 | MathJax: larger. |
| UI primitives | Radix primitives, *per-primitive* imports, only for Tabs/Select/Slider/Accordion/Checkbox | 2–4 | Building accessible composite widgets by hand. |
| Charts | Recharts behind a lazy subpath, **re-evaluated** in Phase 3 against first-party SVG for Bar/Line/Donut/Sparkline | 3 | ECharts: canvas-first, large, weaker a11y. D3 only for custom visuals (P1). |
| Diagrams | Mermaid (P1, lazy, sandboxed output) | 7 | — |
| E2E / a11y | Playwright + axe-core | 2+ | — |
| Docs / Studio | Vite app for Studio. Docs tooling chosen in Phase 5. | 5 | Fumadocs is framework-coupled (Next.js). Decide when docs exist. |
| Releases / CI | Changesets, GitHub Actions | 6 | — |
| Hosting | Cloudflare Pages (static) | 5 | — |
| Rust/WASM, Arrow, workers, Effect | **Deferred** (§14) | — | No measured need. |

## 7. Package boundaries and dependency graph

```
@parergon/core            deps: none (runtime) · devDeps: typescript, vitest, fast-check, @standard-schema/spec (types)
  exports: "." · "./protocol" · "./bindings" · "./validate" · "./stream" · "./registry"
@parergon/react           peer: react ^18.3 || ^19 · deps: @parergon/core
  exports: "." · "./catalog" · "./markdown" (lazy) · "./charts" (lazy) · "./styles.css"
@parergon/planner (P1)    deps: @parergon/core · server-only ("browser": false guard)
apps/studio               private, Vite
```

Rules: core never imports `react`, `document` or `window` (enforced by `types: []` with no DOM lib in core's tsconfig). No package imports a sibling's internals; only public subpaths. Every package is `"sideEffects": false` except CSS.

## 8. Streaming protocol invariants

Envelope on every event: `{ v: 1, type, messageId, streamId, seq }`. These are the properties the reducer guarantees. Each one has a test ID in TRACEABILITY.md.

| ID | Invariant |
|---|---|
| S1 | **Order.** For a given `(messageId, streamId)`, events apply in strictly increasing `seq` order starting at 0, regardless of arrival order within the gap bound. |
| S2 | **Idempotence.** Re-delivering an applied event whose canonical payload matches leaves state *identical* (same object reference). |
| S3 | **Conflict detection.** Re-delivering a `seq` with a different payload changes nothing and emits `stream.duplicate-conflict`. |
| S4 | **Bounded gaps.** Events with `seq > next` are buffered up to `limits.maxBufferedEvents`. Overflow sets `stream: "resync-required"` and drops the buffer. Nothing past the gap is applied. |
| S5 | **Revision CAS.** `surface.patch.baseRevision` must equal the current revision. Otherwise it is rejected (`surface.stale-revision`). A commit sets `revision = base + 1`. A `surface.snapshot` replaces the surface only if `revision > current`. |
| S6 | **Atomicity.** A batch either fully commits or leaves state unchanged. No partially applied or invalid tree is ever observable. |
| S7 | **Validity.** Every committed surface satisfies: the root exists; every child reference resolves; it is acyclic; each node has ≤1 parent; it is within budgets; all types are registered (when a registry is supplied); actions are registered; there are no unsafe URLs; and bindings appear only where permitted. Detached nodes may be *staged* while the stream is open and are GC'd at `message.end` (ADR-005, after external review). |
| S13 | **Frame consistency.** A resolved frame is derived from exactly one `(surface.revision, dataRevision)` pair. `surface.patch` with `dataOps` changes both atomically (ADR-015). |
| S8 | **Finality.** After `message.end`, stream events for that message are rejected (`stream.after-end`). Only the host `revise()` API mutates. |
| S9 | **Text integrity.** Concatenating `text.delta` strings in seq order reproduces the source text for *any* chunking. Byte-level UTF-8 splits are handled by `Utf8Accumulator` before events are formed. A trailing lone high surrogate is withheld from display. |
| S10 | **Determinism.** Same events (any arrival permutation within bounds) + same registry and limits = deep-equal snapshot and identical diagnostics. |
| S11 | **Release.** Removing a node (or GC of an orphan) lists its id in `removedNodeIds` of the commit result, so renderers release local state. |
| S12 | **Isolation.** Events for message A never alter message B. Unknown `messageId` without `message.start` is buffered under S4 rules or rejected. |

## 9. Security threat model (summary)

The full STRIDE-style table is in [THREAT_MODEL.md](THREAT_MODEL.md). Trust boundaries: **model output (untrusted) → engine (enforcer) → host data/actions (trusted, but host-authorized at dispatch)**.

Top controls implemented in Phase 1: own-property JSON Pointer resolution with `__proto__`/`prototype`/`constructor` blocked; declared URL props parsed (after stripping control characters and whitespace) against protocol and origin allowlists, with no binding of host data into URLs unless explicitly allowed (the global string scan was dropped after external review: false positives and bypassable); budgets on nodes, depth, children, string length, patch ops, buffered events and text length; actions referenced only by registered name; no code paths that evaluate strings (`eval`, `Function`, `innerHTML`). Phase 2 adds sanitised Markdown via a hast whitelist; Phase 4 adds action payload schemas, idempotency keys and confirmation policy.

## 10. Performance strategy

1. **Budgets first, optimisation second.** Hard limits make worst cases bounded and measurable.
2. **Structural sharing.** A commit copies only changed nodes and their part, so unchanged nodes keep reference identity and React can skip them via `memo` and selector subscriptions.
3. **Per-node subscription.** `useSyncExternalStore` with node-scoped selectors, so a `data.patch` re-renders only nodes whose bound paths intersect the patched pointer (path-prefix index, Phase 2).
4. **Markdown block memoisation.** Split text into top-level blocks and re-parse only the open tail block on each delta (Phase 2). Without this, streaming cost is quadratic.
5. **Lazy heavy modules** with a text/table fallback while loading. This also covers accessibility.
6. **Measure** with a benchmark harness (Phase 6): reducer commit p50/p95 on the 100-node fixture at 10 ev/s, React commit via Profiler, CLS via Playwright. Results are recorded with machine and browser specs. **No numbers are claimed before they are measured.**
7. **WASM gate:** consider it only if a profiled hot path takes >30% of commit time at the target workload *and* a TS optimisation attempt fails.

## 11. Requirements traceability plan

See [TRACEABILITY.md](TRACEABILITY.md). Every P0 requirement (P01–P12) maps to an implementation unit (module path), test IDs and a verification level (`implemented` → `unit` → `integration` → `browser` → `benchmarked` → `reviewed`). The matrix is updated in the same change that moves a requirement's status. CI (Phase 6) fails if a P0 row has no test ID.

## 12. Phased implementation plan

| Phase | Weeks (PRD §15) | Scope | Exit criteria |
|---|---|---|---|
| 0 Genesis | — | This report, ADRs, threat model, traceability | Approved decisions (§15 below) |
| 1 Foundation | 1–2 | Workspace, protocol, bindings, validator, reducer, store, replay, UTF-8, fixtures | S1–S12 property-tested; P04/P06 unit-tested; core size measured |
| 2 Rendering | 3–4 | Registry↔React, provider, `ParergonMessage`, error boundaries, Markdown (lazy), theme tokens | P01, P03, P09-partial, P10 integration-tested in jsdom + Playwright smoke |
| 3 Intelligence | 5–6 | Data descriptors, manifest, intent rules, pattern library, Kpi/Table/Bar/Line/Donut/Sparkline | P05 golden fixtures; chart lib decision ADR |
| 4 Interaction | 7–8 | Local state store, operators, Select/Slider/Tabs/Form, host actions | P07, P08; focus-retention tests |
| 5 Studio | 9–10 | Playground, replay, inspector, catalog | P11 |
| 6 Hardening | 9–12 | Fuzz, perf, axe, cross-browser, packaging, docs, Changesets | P12 + §14 metrics measured |
| 7 Expansion | 13–16 | Planner, A2UI/AG-UI adapters, P1 components | P13–P15 |

## 13. First implementation milestone (in progress)

**M1 — "Deterministic core"**: `packages/core` with

1. `protocol`: message, part, surface, node, binding, action-ref and event types; runtime guards; default limits.
2. `bindings`: RFC 6901 parse/format, safe resolution, value states (`present`, `null`, `missing`, `loading`, `suppressed`, `invalid`), prop resolution with diagnostics.
3. `validate`: surface graph and policy validator (S7), URL policy, budget enforcement.
4. `registry`: component definitions with Standard Schema props, binding rules and action capabilities.
5. `stream`: pure reducer (S1–S12), RFC 6902 subset for data patches, `createMessageStore` (subscribe/getSnapshot), `Utf8Accumulator`, replay.
6. Golden fixtures and fast-check properties for S1–S4, S6, S9, S10 and binding safety.
7. A measured gzip size report for core.

**Out of scope for M1:** React, Markdown, composition, local interaction state, actions dispatch.

## 14. Explicitly deferred

| Item | Revisit trigger |
|---|---|
| Rust/WASM | A profiled hot path takes >30% of commit time at the target workload, after a TS optimisation attempt |
| Web Workers | Markdown/Mermaid parse blocks the main thread >50 ms on the reference laptop |
| Apache Arrow | Host datasets >100k rows in a real integration |
| Effect, RxJS, signals | Never for core without a new ADR |
| Turborepo | >4 packages, or CI time >5 min |
| Separate `@parergon/protocol` package | A non-JS implementation or standalone planner consumer exists |
| Vue/Svelte renderers | P16 demand signal |
| A2UI `ChildList` templates, AG-UI subagents | P14 adapter work |
| Canvas/WebGL charts | Chart point budget is raised above SVG's practical limit |

## 15. Decisions requiring your approval

**Update 14 Dec 2026:** items 1, 2, 3 and 5 are approved (all PRD change proposals accepted; PRD v1.1). Item 4 (name, scope, licence) is still open.

**Update 15 Dec 2026:** licence decided: Apache-2.0 (`LICENSE`, `NOTICE`, every package manifest). The repository is public. The name and npm scope are still open.

Only consequential, hard-to-reverse choices are listed. Everything else follows the ADRs and can change cheaply.

1. **Core validation strategy (ADR-004).** Core has zero runtime dependencies and accepts any Standard Schema for component props, instead of the PRD's "Zod or JSON Schema". *Proceeding with this; the PRD already allows it.*
2. **Bundle accounting (PC-1).** Markdown is a lazy subpath measured separately from the 45 KB core target. This changes how a PRD acceptance metric is read, so it needs your sign-off.
3. **Package plan.** Publish `@parergon/core` and `@parergon/react` only, with subpaths, instead of the 9-package split in the brief. *Proceeding with this; it matches PRD §9.*
4. **Name, npm scope and licence.** Still open in the PRD. They don't block code; `@parergon/*` and "UNLICENSED/private" are placeholders until you decide (MIT vs Apache-2.0: Apache-2.0 adds a patent grant, MIT is simpler).
5. **Data Descriptor contract (G1, §5.4)** as the Automatic-mode input. Needed before Phase 3, not before Phase 1.
