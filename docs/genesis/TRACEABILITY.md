# Requirements Traceability Matrix

Verification levels: `—` not started · `impl` implemented · `unit` unit tested · `integ` integration tested · `browser` browser verified · `bench` benchmarked · `review` independently reviewed.
A level is only recorded after the corresponding test **passed** in this repository.

**Last run:** 17 Dec 2026, Node 24.19.0, Windows 11, on the change that added the cards for agents (ADR-038).

| Check | Result |
|---|---|
| `pnpm verify` | passed: core 361 tests, React 709 and one marked as a known limit, trials 41, fixed questions 81, Worker 17, React 18 smoke 6, first load 44.99 KB of 45 KB |
| `pnpm consumer` | passed, under React 18 and 19 |
| Playwright in Edge | passed: docs 11, showcase 18, landing 13, Studio 76. Firefox and WebKit run in CI |
| Independent review | an agent that had not written the cards proved 93 cases wrong. 92 were fixed and are kept as tests. Nobody has read the corrected version again |
| Real models | not tried with these cards |

**Run before it:** 17 Dec 2026, Node 24.19.0, Windows 11, on the change that added the second reader (ADR-037).

| Check | Result |
|---|---|
| `pnpm verify` | passed: core 361 tests, React 520, trials 41, fixed questions 81, Worker 17, React 18 smoke 6, first load 44.99 KB of 45 KB |
| `pnpm consumer` | passed, under React 18 and 19 |
| Playwright in Edge | the Studio's 10 chat tests and all 10 of the docs passed. The rest, Firefox and WebKit run in CI |
| Second reader, 18 new questions three times, `gemini-3.5-flash-lite` | right answers 46 of 54 before and 50 after, none spoiled. See [the trial](../prompt-trial.md#a-second-reader) for what that does not show |

**Run before it:** 17 Dec 2026, Node 24.19.0, Windows 11, on the change that added Trials (ADR-036).

| Check | Result |
|---|---|
| `pnpm verify` | passed: core 361 tests, React 509, trials 41, fixed questions 63, Worker 13, React 18 smoke 6, first load 44.99 KB of 45 KB |
| `pnpm consumer` | passed, under React 18 and 19 |
| Playwright in Edge | landing 13, showcase 18 and docs 10 passed. Studio 74 of 75. The one failure was real: the header was cut off at 981 pixels. It was corrected, and that test and 69 others of the Studio then passed. Five phone tests were not run again here |
| `node packages/trials/scripts/plan.mjs 10000` | false finds in at most 1.40% ± 0.23% of made-up studies, for the four comparisons together. See [the protocol](../trials-protocol.md) |
| Firefox and WebKit | not run here, only in CI |

Trials goes beyond the PRD. Its code is tested, and its first design was reviewed by an agent that proved fifteen faults. **No person has taken part**, so nothing is known yet about which layout people read best.

**Run before it:** 17 Dec 2026, Node 24.19.0, Windows 11, on the change that added the coverage checks, the fixed questions, the AG-UI adapter and the installable packages (ADR-035).

| Check | Result |
|---|---|
| `pnpm verify` | passed: core 361 tests, React 508, fixed questions 63, Worker 13, React 18 smoke 6, first load 45.00 KB of 45 KB |
| `pnpm consumer` | passed: both packages packed, installed with npm outside the repository and type-checked, loaded, drawn and built under React 18.3.1 and 19.3.1. The AI SDK example ran from the packed copies against a stand-in model |
| Playwright in Edge | passed: landing 13, Studio 60, showcase 18, docs 10 |
| Real models | 24 questions each, see [prompt-trial.md](../prompt-trial.md) |
| Firefox and WebKit | not run here, only in CI |

**Run before it:** 17 Dec 2026, Node 24.19.0, Windows 11, on the change that added the business cards and took the card out of the showcase's left column.

| Check | Result |
|---|---|
| `pnpm verify` | passed: core 226 tests, React 401, React 18 smoke 6, size within 45 KB |
| Playwright in Edge | docs 10 of 10, showcase 18 of 18, Studio 31 of 32. The one failure was the test itself, which followed a link to a component that does not exist. Corrected, it passed three times alone; the whole Studio suite was not run again |
| Firefox and WebKit | not run here, only in CI |

Two hostile reviews by agents found the faults the cards were corrected for. No person outside the project has reviewed them, and no real model had been measured choosing them at the time.

**Run before it:** 16 Dec 2026, Node 24.19.0, Windows 11, on faster updates and cheaper card shadows (ADR-024).

| Check | Result |
|---|---|
| `pnpm verify` | passed: core 200 tests, React 163, React 18 smoke 6 |
| Size, minified + gzip | core + react initial **44.98 KB** (PRD ≤ 45 KB) |
| Playwright, production build, Microsoft Edge | Studio 32 of 32, showcase 15 of 15, docs 10 of 10 |
| Commit p95 in Edge, full speed | 4.4 ms (limit 50 ms) |
| Commit p95 in Edge, CPU 4x slower | **not met: 64.5 ms**, median 11.1 ms. A fixed piece of arithmetic timed under the same slowdown had a median of 23.6 ms and a p95 of 94.2 ms, so the slowdown itself spreads this far on this laptop and the p95 says little about Parergon. The limit stays, and the control is now reported beside it |
| WebKit in CI, text update to paint, median | 42 to 45 ms before the shadow change, 6 to 8 ms after, same runner |

**Run before it:** 16 Dec 2026, Node 24.19.0, on the docs site, seven new components and smoother controls (ADR-023), commit db99cb2.

| Check | Result |
|---|---|
| `pnpm verify` (Windows 11) | passed: core 193 tests, React 163, React 18 smoke 6 |
| Size, minified + gzip | core + react initial **44.99 KB** (PRD ≤ 45 KB) |
| CI: verify, Playwright for Studio, showcase and docs, PRD metrics in Chromium, Firefox and WebKit | passed. CI skips the slow-CPU measurement |
| Commit p95 in Edge, full speed | 5.6 and 5.8 ms (limit 50 ms) |
| Commit p95 in Edge, CPU 4x slower | **not met: 78.9 and 70.8 ms.** The commit before this one (9432c87), run in turn on the same laptop, gave 84.8 and 60.9 ms with the same medians, so this change did not cause it. The 33.2 ms recorded below was not reproduced, and why is not known |
| By eye, Chrome | nine docs pages, light or dark, wide or phone |

**Run before it:** 16 Dec 2026, Node 24.19.0, Windows 11, on the change to one-story cards and host-declared sources (ADR-022).

| Check | Result |
|---|---|
| `pnpm verify` | passed: core 193 tests, React 150, React 18 smoke 6 |
| Size, minified + gzip | core + react initial **41.38 KB** (PRD ≤ 45 KB) |
| Playwright, production build, Microsoft Edge | showcase 15 of 15; Studio 32 of 32. The first run found a contrast failure of 4.39:1 on the Studio's refusal button, since fixed |
| PRD §14 measurements (`pnpm metrics`) | 9 of 9 in Edge: commit p95 6.3 ms, 33.2 ms with the CPU 4x slower |
| By eye | all 31 components and five brands in light, components in dark, both sites on a phone, one card in forced colours |

**Run before it:** 16 Dec 2026, Node 24.19.0, Windows 11, on the change to soft nested panels and event-driven motion (ADR-021).

| Check | Result |
|---|---|
| `pnpm verify` | passed: core 193 tests, React 143, React 18 smoke 6 |
| Size, minified + gzip | core + react initial **40.60 KB** (PRD ≤ 45 KB) |
| Playwright, production build, Microsoft Edge | showcase 15 of 15. Studio: every test passed at least once, but no single run passed whole: another program held the CPU at 100% and two or three long axe tests ran out of time in each run, with no violation reported |
| Metrics, Microsoft Edge | 8 of 9. The run with the CPU slowed 4x missed its 50 ms bar on that busy machine; see ADR-021 for the comparison |

**Earlier the same day:** 16 Dec 2026, on the change that added the A2UI 1.0 adapter.

| Check | Result |
|---|---|
| `pnpm verify` (build, typecheck, tests, React 18 smoke, size) | passed: core 193 tests, React 132, React 18 smoke 6 |
| Size, minified + gzip | core full entry 29.53 KB; core + react initial **38.79 KB** (PRD ≤ 45 KB); lazy Markdown + KaTeX 143.79 KB. The A2UI adapter is loaded only by apps that import it |
| Playwright, production build, Microsoft Edge | showcase 15 of 15; Studio 32 of 32 |
| PRD §14 measurements (`pnpm metrics`) | 9 of 9 in Edge: commit p95 5.4 ms, 37.9 ms with the CPU 4x slower (table and chart rows 48.9 ms) |

**Found by measuring, 16 Dec:** in Firefox a click on a tab was lost in 4 of 40 runs. When the Markdown module loaded, the text above grew by 26 px between press and release. The plain text now has the same paragraphs as the Markdown that replaces it, and a test compares positions. CI then passed in Chromium, Firefox and WebKit.

**Not done:** no manual screen-reader check, no visual-regression suite, no 60 human-labelled presentation cases, no external developers. No person outside the project has reviewed it.

<details><summary>Earlier runs</summary>

**Run:** 15 Dec 2026, Node 24.19.0, Windows 11, on the change that added arrival motion and the new look of both sites.

| Check | Result |
|---|---|
| `pnpm verify` (build, typecheck, tests, React 18 smoke, size) | passed: core 161 tests, React 87, React 18 smoke 6. The run before it failed only because five Vitest workers timed out while starting |
| Size, minified + gzip | core full entry 21.41 KB; core + react initial **38.50 KB** (PRD ≤ 45 KB); lazy Markdown + KaTeX 143.78 KB |
| Playwright, production build, Microsoft Edge | showcase 15 of 15; Studio 32 of 32 (its run came just before a last SDK change that shortens over-long axis labels) |
| PRD §14 measurements (`pnpm metrics`) | 8 of 8, see below |

**Last run:** 15 Dec 2026, Node 24.19.0, Vitest 5.1.2. Core 10 files / 152 tests passed. React 2 files / 23 tests passed (jsdom + Testing Library + axe-core). React 18 smoke 1 file / 6 tests passed. All inside one full `pnpm verify` run. Branded themes (PRD §12, "Include light/dark and branded themes"): the SDK takes a `brand` with separate light and dark colours, applied as inline custom properties the stylesheet reads, so `system` still follows the reader and no stylesheet is injected; colour values must be plain hex, rgb() or hsl(), anything else is dropped. The Studio has a Brand picker in the chat header, on each catalog example and in the palette, saved with the other preferences. `checkBrand` only judges hex pairs and each series colour's contrast; it does not check colour-blind separation, which was checked for the presets with the palette validator. Playwright now has 29 tests, all passing in one full run after the brand tests were added (the 26 below plus 3). Playwright: 26 end-to-end tests against a production build in Microsoft Edge (desktop at 1440 × 900 and a Pixel 7 phone profile), passing on three consecutive full runs (78 of 78), with the scroll test also passing 20 repeats. Writing the suite found five real defects, all fixed: New chat crashed the Studio (a `useState` initial value read the first turn on every render); scrolling up during or just after an answer could pull the reader back to the bottom (an in-flight smooth auto-scroll resumed, and content-visibility resizes re-pinned before the scroll event); on phones the chat stayed visible under the Catalog; the inspect tag's node id failed contrast; and the Inspect button's accessible name changed with screen size. CI (`.github/workflows/ci.yml`) runs on every push and pull request. Its first runs were refused by a billing limit while the repository was private; after it was made public (15 Dec 2026) the first run passed both jobs: verify (build, typecheck, tests, React 18 smoke, size) and Playwright in Chromium on Ubuntu, Studio 29 of 29 and showcase 9 of 9 (run 49514289103). A push to main then deploys the showcase and the Studio to GitHub Pages (PRD §13 static hosting: https://kesh3805.github.io/parergon/ and `/studio/`) only if both jobs pass; the first deploy was checked in Edge, with both apps loading with no failed requests or page errors. Writing CI also found that `pnpm verify` failed on a fresh clone because it typechecked before building; it now builds first. `pnpm typecheck`, `pnpm build` and `pnpm size` exit 0. Size (Vite 8.4.2, minified + gzip): core full entry 20.46 KB; core + react initial 30.53 KB (PRD ≤ 45 KB: PASS); lazy Markdown + KaTeX 143.23 KB. **Browser verified** means checked interactively in a Chromium browser on the Studio v2 dev server. An earlier pass covered 1440 and 375 px, light and dark, with axe-core 4.14.1 run in the page (contrast included): 0 violations across 100 runs (7 scenarios × 7 panel tabs × 2 themes, inspector drawer open where the scenario has nodes, plus the open picker and command palette). After the critique fixes, a second pass ran at 1440, 768 and 390 px with axe at 0 violations: light and dark at 1440 on "Rejected spec" (refusal placeholder, refused inspector), and "Regional dashboard" with the inspector open at 390 and 768. That pass checked real key presses (Space, P, S, Ctrl K, typing and Enter in the palette), dispatched keys where the automation could not send them (`?`, Escape on dialogs, the split separator's arrows), focus returning after the palette closes, permalink restore, the drawer clearing the timeline without reflowing the preview, and no target under 24 px or horizontal overflow at 390 px. After the chat redesign, a third pass at 1440 and 390 px (light and dark) checked: the first answer streaming on load; a typed question routed to the deploy answer and streaming text then KPIs; an unmatched question getting the offline reply; a suggested question producing the refusal placeholder; scrubbing an answer from the Events tab; and inspect-clicking a KPI in an older answer moving the devtools to it. axe reported 0 violations with four answers on the page. A fourth pass added the Catalog space and the ChatGPT-style chat: every one of the 30 catalog examples rendered and validated with no diagnostics, and axe reported 0 violations on each example page in light and dark at 1440 px (PRD §14 "catalog fixtures"), plus the chat and Catalog at 390 px with no target under 24 px and no horizontal overflow. Streaming smoothness was measured, not benchmarked: on the dev server with the Events tab open, long tasks during the longest answer went from 30–60 per answer (worst 950 ms) before the fixes to 27–40 (worst 122 ms) after, and to 0–3 for the other answers; a production build after the fixes showed 0–6 per answer (worst 109 ms). No production build was measured before the fixes, so those two are not a before-and-after pair. All of it was taken in a background browser pane, so it shows direction, not frame rates. The pane was not on screen during this run, so CSS animations were fast-forwarded for screenshots; motion was checked by its end states, not watched. Nothing is benchmarked, screen-reader tested by a person, or independently reviewed.

</details>

## P0

| ID | Requirement | Implementation unit | Acceptance tests | Status |
|---|---|---|---|---|
| P01 | Markdown renderer (GFM, math, safe HTML, incomplete tokens) | `react/markdown` (unified → remark-gfm/math → rehype-sanitize → rehype-katex, lazy); `core/stream/text.ts` | `render.test.tsx › Markdown mode` (raw HTML dropped, unsafe links, blocked remote images, partial tokens, lazy fallback); `stream.property.test.ts` | **unit**, **browser** (Studio: table, code, KaTeX, task list) |
| P02 | Incremental streaming (order, UTF-8 splits, duplicates) | `core/stream/reducer.ts`, `core/stream/text.ts`, `react` StoreMessage | `reducer.test.ts`, `stream.property.test.ts`, `fixtures.test.ts`, `render.test.tsx › Streaming via store` (stable DOM for finished blocks) | **unit**, **integ**, **browser** (Studio replay; duplicate dispatch surfaced as `stream.duplicate`) |
| P03 | Typed catalog (schema, impl, fallback, a11y contract) | `core/registry`; `react/catalog` (38 components) | `validate.test.ts › registry`; `render.test.tsx › full catalog fixture` | **unit**, **integ** |
| P04 | Data bindings (RFC 6901, diagnostics, 0 preserved) | `core/bindings` (pointer, resolve, pipe) | `bindings.test.ts`, `interaction.test.ts`, `stream.property.test.ts`; zero preserved in `render.test.tsx` | **unit**, **browser** ($0 month in Studio) |
| P05 | Deterministic composition | `core/compose` | `compose.test.ts` (17 golden fixtures), `compose.property.test.ts` (random + seeded coverage) | **unit**, **browser** (Revenue overview) |
| P06 | Declarative layout validation | `core/validate` | `validate.test.ts`, `fixtures/invalid/*`, `render.test.tsx › rejects an invalid spec` | **unit**, **browser** (Rejected spec: invented number, `javascript:` URL, unknown type) |
| P07 | Interactive state survives appends, resets on identity change | `core/stream` local state + pipes; `react` Select/Slider/Checkbox/Tabs | `interaction.test.ts`; `render.test.tsx › one filter updates every related visual`, `preserves local state…`, tabs keyboard | **unit**, **integ**, **browser** (Regional dashboard filter) |
| P08 | Host actions (typed payload, states, confirmation) | `core/registry` action refs; `react` `useNodeActions` | `render.test.tsx › dispatches registered actions…`, `refuses unregistered actions…` | **unit**, **browser** (confirm → Working… (disabled) → Done) |
| P09 | Design system (themes, tokens, container queries, branded themes) | `react/styles.css`; `react/src/brand.ts` (`brand` prop on `ParergonProvider`, `brands` presets Gallery, Harbor, Ember and Graphite, `checkBrand`, `contrast`) | contrast computed for every text/control token pair (≥ 4.5:1 text, ≥ 3:1 controls); chart palettes validated (dataviz validator), including each preset's series in light and dark; `brand.test.tsx` (9 tests: every preset and the defaults pass `checkBrand`, failing pairs are reported, tokens land per scheme, non-colour values are dropped) ; arrival motion in `react/src/arrival.ts` (ADR-019): `arrival.test.tsx`, showcase `streamed blocks arrive in order…` | **unit**, **browser** (light/dark, axe contrast), **e2e** (axe in light and dark on every devtools tab and every catalog example; `brand.spec.ts`: every preset in light and dark on the chat and nine catalog examples, and the choice persists); no visual-regression suite |
| P10 | Error isolation | `react` NodeBoundary; `core` per-surface rejection (ADR-016) | `render.test.tsx › contains a throwing component`; `reducer.test.ts › error isolation in non-streaming input` | **unit**, **integ**, **browser** |
| P11 | Playground | `apps/studio` (Studio v2: every scenario replayed as a protocol event trace through the real store; a chat whose answers stream through the store event by event, offline keyword routing to recorded answers, time travel per answer at 0.25×–4× or instant, binding provenance with intermediate pipe values, refusal placeholders and "why refused", fault injection, exports, permalinks; a Catalog space with an engine-rendered example, props and contract for each of the 30 default components, see PC-10) | `apps/studio/e2e` (Playwright 1.66, 26 tests: chat, devtools, catalog, axe, phone); manual browser review; the exported Vitest test for "Rejected spec" was run and passed | **e2e** (Playwright, Microsoft Edge), **browser** (manual) |
| P12 | Packaging (ESM, types, tree-shaking, React 18/19 smoke) | package manifests; `scripts/size.mjs` (core, react); `tests/react18` | `pnpm size`; `react18.test.tsx` (run by `pnpm smoke`) | ESM + types + size measured; **integ** under React 18.3.1 (`tests/react18`: the built package, with every React import aliased to 18, renders a planned surface with bound data and local state, streams from a store with a data patch, isolates a throwing component, runs a host action, and server-renders then hydrates with no warnings; it also typechecks against `@types/react` 18); not published |

## P1

| ID | Requirement | Implementation unit | Acceptance tests | Status |
|---|---|---|---|---|
| P14 | Protocol adapters: A2UI v1.0 subset, AG-UI events, compatibility fixtures | `core/adapters/a2ui*.ts` (ADR-020) | `core/test/a2ui.test.ts`; `react/test/a2ui.test.tsx` (the 43 official A2UI 1.0 examples, unmodified) | **partial**: A2UI **unit** and **integ**. The examples were looked at in Edge, on a light theme only. AG-UI: `core/adapters/ag-ui.ts`, **unit** only (`core/test/ag-ui.test.ts`, 135 tests whose events are checked against the schemas of `@ag-ui/core` 1.0.5). Not tried against a running agent |

## Flagship experiences (PRD §4) → showcase

`apps/showcase` is the separate showcase app the PRD asks for in §12 ("independent application shell and original visual design"): one conversation per flagship, each answer recorded and streamed through the real engine store, with no model call. Tests are in `apps/showcase/e2e/showcase.spec.ts` (Playwright, 15 tests).

| Flagship | What the showcase does | Test | Status and gaps |
|---|---|---|---|
| 1 Business analysis | KPIs, a trend chart and a comparison table bound to host data; one Period filter updates all of them locally | `business analysis: one period filter…` | **e2e** |
| 2 Learning | Explanation, a calculator (two sliders driving KPIs and a chart), a quiz with instant feedback | `learning: the calculator follows…` | **e2e**. The calculator has no arithmetic: the host supplies a precomputed table and the sliders filter it with the allowlisted pipe. The quiz is a component the app registers through the public catalog API (`Quiz` is P1 in §7), not part of the SDK catalog |
| 3 Decision-making | A comparison table and a form whose Plan selector dispatches a host action, with confirmation, payload schema validation and error feedback | `decision: the choice dispatches…` | **e2e** |
| 4 Technical work | Markdown, code in tabs and file references stream together; a tab chosen mid-stream keeps its selection while later text arrives | `technical: a finished block keeps…` | **e2e**. Validated diagrams are **not built**: there is no diagram component (Mermaid is P1) |
| 5 Compatibility | One AI SDK `UIMessage` shown as plain Markdown or with its trusted tool result as structured UI, switched without touching the transport | `compatibility: Markdown keeps the prose…` | **e2e** |

Building it found two SDK gaps, both fixed: the schema builder `s` was not exported, so a host could not define its own component without another schema library; and line and bar charts could only label series by field name (new optional `labels` and `xLabel`, covered by `labels.test.tsx`). It also found a heading-order violation (an answer's section heading followed the page title with no level between), fixed by making each question an `h2`.

## Streaming invariants → tests

| Invariant | Test |
|---|---|
| S1 order | `stream.property.test.ts › S1/S10: any arrival permutation within the buffer bound yields deep-equal state` |
| S2 idempotence | `stream.property.test.ts › S2: re-delivering any already-applied events never changes state` |
| S3 conflict | `reducer.test.ts › flags conflicting duplicates (applied and buffered)` |
| S4 bounded gaps | `reducer.test.ts › requires resync on buffer overflow and recovers via resync()` |
| S5 revision CAS | `reducer.test.ts › rejects stale revisions (CAS) and invalid batches atomically` |
| S6 atomicity | `reducer.test.ts › rejects stale revisions (CAS) and invalid batches atomically` |
| S7 validity | `validate.test.ts` |
| S8 finality | `reducer.test.ts › rejects stream events after end but allows host revise()` |
| S9 text integrity | `stream.property.test.ts › S9: any chunking reproduces the text`, `› S9: UTF-8 byte splits at any position…` |
| S10 determinism | `stream.property.test.ts`, `fixtures.test.ts` (golden) |
| S11 release | `reducer.test.ts › reports removed nodes and GCs staged orphans at message end (S11)` |
| S12 isolation | `reducer.test.ts › isolates messages and streams (S12)` |
| S13 frame consistency | `reducer.test.ts › applies patch + dataOps atomically and bumps both revisions`, `› keeps frame nodes by reference when unaffected (dirty-node reuse)` |

## PRD §14 metrics → measurements

Measured with `pnpm metrics` (`tests/metrics`) against a production build in Edge (Chromium 159) at 1200 × 900, on a laptop with a Core i5-1135G7 and 16 GB. CI repeats them in Chromium, Firefox and WebKit on each push and gates the deploy; the numbers here are the laptop's. Each run writes its commit, machine and results to `tests/metrics/results/`.

| Metric | Result | Status |
|---|---|---|
| Core ≤ 45 KB gzip | 38.50 KB for core + React | **met** |
| p95 event-to-commit < 50 ms, 100 visible nodes, 10 events/s | 300 events: reducer p95 **0.7 ms**, React commit p95 **6.9 ms**, next paint p95 21.8 ms. With the CPU slowed 4×: commit p95 **42 ms**, though one kind of event, new table and chart rows, reaches 55 ms | **met** |
| No lost input state over 100 appends | selection, checkbox, tab, focus and slider kept while typing continues; the recorded log replays to the same state and DOM | **met** |
| Validation: invalid fixtures refused | 10 of 10 refused for their own fault, each with prose kept and a line for the reader; a valid control renders | **met** |
| Accessibility | axe: no violations on the chat, devtools, all 38 catalog examples and every showcase answer, light and dark | **automated part met**; no manual screen-reader check |
| Data grounding | 17 golden fixtures, 52 values compared with expectations written by hand from the host data; swapped and missing values are caught | **met** |
| Layout at 320, 480, 768, 1200 px | 54 cases including long words and huge numbers, no overflow | **met**; no visual-regression suite |
| Presentation: 60 labelled cases | needs people to label them | **not measured** |
| Integration: 3 external developers | needs the developers | **not measured** |

**Smoothness** (asked for by the product owner; the PRD sets no target). Six showcase answers streamed at their real pace: median frame 16.7 ms and p95 16.8 ms in all six, one frame over 50 ms among 1,365, cumulative layout shift 0 in five and 0.014 in the sixth (0.1 is Core Web Vitals' "good" line).

**What measuring found.** Long one-line `$$…$$` formulas pushed the page wide on phones, and a chart's only axis label could be cut off at 320 px; both are fixed. Three mismatches in the grounding run were mistakes in the hand-written expectations, not in the page. An earlier version of this harness could pass without proving much (no negative controls, expectations derived from the code under test); a critique found that, and its numbers were discarded.
