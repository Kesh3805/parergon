# Requirements Traceability Matrix

Verification levels: `—` not started · `impl` implemented · `unit` unit tested · `integ` integration tested · `browser` browser verified · `bench` benchmarked · `review` independently reviewed.
A level is only recorded after the corresponding test **passed** in this repository.

**Last run:** 15 Dec 2026, Node 24.19.0, Vitest 5.1.2. Core 10 files / 152 tests passed. React 2 files / 23 tests passed (jsdom + Testing Library + axe-core). React 18 smoke 1 file / 6 tests passed. All inside one full `pnpm verify` run. Playwright: 26 end-to-end tests against a production build in Microsoft Edge (desktop at 1440 × 900 and a Pixel 7 phone profile), passing on three consecutive full runs (78 of 78), with the scroll test also passing 20 repeats. Writing the suite found five real defects, all fixed: New chat crashed the Studio (a `useState` initial value read the first turn on every render); scrolling up during or just after an answer could pull the reader back to the bottom (an in-flight smooth auto-scroll resumed, and content-visibility resizes re-pinned before the scroll event); on phones the chat stayed visible under the Catalog; the inspect tag's node id failed contrast; and the Inspect button's accessible name changed with screen size. CI (`.github/workflows/ci.yml`: verify, then Playwright in Chromium) is written but has **not run**: GitHub refused to start its first jobs because of a billing limit on the account. Its steps were rehearsed locally from a clean checkout (no `dist`), with `CI=true` and Edge in place of Chromium: verify passed and the suite passed 26 of 26. Writing CI also found that `pnpm verify` failed on a fresh clone because it typechecked before building; it now builds first. `pnpm typecheck`, `pnpm build` and `pnpm size` exit 0. Size (Vite 8.4.2, minified + gzip): core full entry 20.46 KB; core + react initial 30.53 KB (PRD ≤ 45 KB: PASS); lazy Markdown + KaTeX 143.23 KB. **Browser verified** means checked interactively in a Chromium browser on the Studio v2 dev server. An earlier pass covered 1440 and 375 px, light and dark, with axe-core 4.14.1 run in the page (contrast included): 0 violations across 100 runs (7 scenarios × 7 panel tabs × 2 themes, inspector drawer open where the scenario has nodes, plus the open picker and command palette). After the critique fixes, a second pass ran at 1440, 768 and 390 px with axe at 0 violations: light and dark at 1440 on "Rejected spec" (refusal placeholder, refused inspector), and "Regional dashboard" with the inspector open at 390 and 768. That pass checked real key presses (Space, P, S, Ctrl K, typing and Enter in the palette), dispatched keys where the automation could not send them (`?`, Escape on dialogs, the split separator's arrows), focus returning after the palette closes, permalink restore, the drawer clearing the timeline without reflowing the preview, and no target under 24 px or horizontal overflow at 390 px. After the chat redesign, a third pass at 1440 and 390 px (light and dark) checked: the first answer streaming on load; a typed question routed to the deploy answer and streaming text then KPIs; an unmatched question getting the offline reply; a suggested question producing the refusal placeholder; scrubbing an answer from the Events tab; and inspect-clicking a KPI in an older answer moving the devtools to it. axe reported 0 violations with four answers on the page. A fourth pass added the Catalog space and the ChatGPT-style chat: every one of the 30 catalog examples rendered and validated with no diagnostics, and axe reported 0 violations on each example page in light and dark at 1440 px (PRD §14 "catalog fixtures"), plus the chat and Catalog at 390 px with no target under 24 px and no horizontal overflow. Streaming smoothness was measured, not benchmarked: on the dev server with the Events tab open, long tasks during the longest answer went from 30–60 per answer (worst 950 ms) before the fixes to 27–40 (worst 122 ms) after, and to 0–3 for the other answers; a production build after the fixes showed 0–6 per answer (worst 109 ms). No production build was measured before the fixes, so those two are not a before-and-after pair. All of it was taken in a background browser pane, so it shows direction, not frame rates. The pane was not on screen during this run, so CSS animations were fast-forwarded for screenshots; motion was checked by its end states, not watched. Nothing is benchmarked, screen-reader tested by a person, or independently reviewed.

## P0

| ID | Requirement | Implementation unit | Acceptance tests | Status |
|---|---|---|---|---|
| P01 | Markdown renderer (GFM, math, safe HTML, incomplete tokens) | `react/markdown` (unified → remark-gfm/math → rehype-sanitize → rehype-katex, lazy); `core/stream/text.ts` | `render.test.tsx › Markdown mode` (raw HTML dropped, unsafe links, blocked remote images, partial tokens, lazy fallback); `stream.property.test.ts` | **unit**, **browser** (Studio: table, code, KaTeX, task list) |
| P02 | Incremental streaming (order, UTF-8 splits, duplicates) | `core/stream/reducer.ts`, `core/stream/text.ts`, `react` StoreMessage | `reducer.test.ts`, `stream.property.test.ts`, `fixtures.test.ts`, `render.test.tsx › Streaming via store` (stable DOM for finished blocks) | **unit**, **integ**, **browser** (Studio replay; duplicate dispatch surfaced as `stream.duplicate`) |
| P03 | Typed catalog (schema, impl, fallback, a11y contract) | `core/registry`; `react/catalog` (30 components) | `validate.test.ts › registry`; `render.test.tsx › full catalog fixture` | **unit**, **integ** |
| P04 | Data bindings (RFC 6901, diagnostics, 0 preserved) | `core/bindings` (pointer, resolve, pipe) | `bindings.test.ts`, `interaction.test.ts`, `stream.property.test.ts`; zero preserved in `render.test.tsx` | **unit**, **browser** ($0 month in Studio) |
| P05 | Deterministic composition | `core/compose` | `compose.test.ts` (17 golden fixtures), `compose.property.test.ts` (random + seeded coverage) | **unit**, **browser** (Revenue overview) |
| P06 | Declarative layout validation | `core/validate` | `validate.test.ts`, `fixtures/invalid/*`, `render.test.tsx › rejects an invalid spec` | **unit**, **browser** (Rejected spec: invented number, `javascript:` URL, unknown type) |
| P07 | Interactive state survives appends, resets on identity change | `core/stream` local state + pipes; `react` Select/Slider/Checkbox/Tabs | `interaction.test.ts`; `render.test.tsx › one filter updates every related visual`, `preserves local state…`, tabs keyboard | **unit**, **integ**, **browser** (Regional dashboard filter) |
| P08 | Host actions (typed payload, states, confirmation) | `core/registry` action refs; `react` `useNodeActions` | `render.test.tsx › dispatches registered actions…`, `refuses unregistered actions…` | **unit**, **browser** (confirm → Working… (disabled) → Done) |
| P09 | Design system (themes, tokens, container queries) | `react/styles.css` | contrast computed for every text/control token pair (≥ 4.5:1 text, ≥ 3:1 controls); chart palettes validated (dataviz validator) | **browser** (light/dark, axe contrast), **e2e** (axe in light and dark on every devtools tab and every catalog example); no visual-regression suite |
| P10 | Error isolation | `react` NodeBoundary; `core` per-surface rejection (ADR-016) | `render.test.tsx › contains a throwing component`; `reducer.test.ts › error isolation in non-streaming input` | **unit**, **integ**, **browser** |
| P11 | Playground | `apps/studio` (Studio v2: every scenario replayed as a protocol event trace through the real store; a chat whose answers stream through the store event by event, offline keyword routing to recorded answers, time travel per answer at 0.25×–4× or instant, binding provenance with intermediate pipe values, refusal placeholders and "why refused", fault injection, exports, permalinks; a Catalog space with an engine-rendered example, props and contract for each of the 30 default components, see PC-10) | `apps/studio/e2e` (Playwright 1.66, 26 tests: chat, devtools, catalog, axe, phone); manual browser review; the exported Vitest test for "Rejected spec" was run and passed | **e2e** (Playwright, Microsoft Edge), **browser** (manual) |
| P12 | Packaging (ESM, types, tree-shaking, React 18/19 smoke) | package manifests; `scripts/size.mjs` (core, react); `tests/react18` | `pnpm size`; `react18.test.tsx` (run by `pnpm smoke`) | ESM + types + size measured; **integ** under React 18.3.1 (`tests/react18`: the built package, with every React import aliased to 18, renders a planned surface with bound data and local state, streams from a store with a data patch, isolates a throwing component, runs a host action, and server-renders then hydrates with no warnings; it also typechecks against `@types/react` 18); not published |

## Streaming invariants → tests

| Invariant | Test |
|---|---|
| S1 order | `stream.property.test.ts › any permutation within buffer yields same state` |
| S2 idempotence | `stream.property.test.ts › duplicates are no-ops` |
| S3 conflict | `reducer.test.ts › conflicting duplicate emits diagnostic` |
| S4 bounded gaps | `reducer.test.ts › buffer overflow requires resync` |
| S5 revision CAS | `reducer.test.ts › stale baseRevision rejected` |
| S6 atomicity | `reducer.test.ts › invalid batch leaves state unchanged` |
| S7 validity | `validate.test.ts` |
| S8 finality | `reducer.test.ts › events after end rejected` |
| S9 text integrity | `stream.property.test.ts › arbitrary chunking`, UTF-8 byte-split property |
| S10 determinism | `stream.property.test.ts`, `fixtures.test.ts` (golden) |
| S11 release | `reducer.test.ts › removed nodes reported` |
| S12 isolation | `reducer.test.ts › isolates messages and streams` |
| S13 frame consistency | `reducer.test.ts › applies patch + dataOps atomically`, `› keeps frame nodes by reference` |

## PRD §14 metrics → plan

| Metric | Measurement | Phase |
|---|---|---|
| Core ≤45 KB gzip | `pnpm size` (gzip of built ESM) | 1 onward |
| p95 <50 ms | benchmark harness, reducer + React Profiler | 6 |
| No lost input state | 100-append Playwright test | 4 |
| Validation | `fixtures/invalid/*` all rejected | 1 onward |
| Accessibility | axe-core in Playwright | 2 onward |
| Data grounding | golden fixtures compare rendered vs host data | 3 |
| Layout | Playwright widths 320/480/768/1200 | 2 onward |
| Presentation | 60 labelled cases | 3/6 |
| Integration | 3 external developers | 6 |
